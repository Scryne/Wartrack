import http from "http";
import type { AddressInfo } from "net";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import db from "../src/db";
import { createApp } from "../src/app";
import { isDue } from "../src/jobs";
import * as safeFetchModule from "../src/lib/safeFetch";
import { startOfIstanbulDay } from "../src/lib/time";
import { runIngestCycle, announceThreatChange } from "../src/services/ingest.service";
import { setClassifier } from "../src/services/relevance.service";
import { RSS_SOURCES, getArticles, getFeedMetrics, getSourceStats, saveArticles, type Article } from "../src/services/rss.service";

const app = createApp(["http://localhost:5173"]);
const KEY = "test-shared-secret-0123456789";

interface Item { title: string; description?: string; guid: string; pubDate?: string }

const feedXml = (items: Item[]) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items
    .map((i) => `<item><title>${i.title}</title><description>${i.description ?? ""}</description><guid>${i.guid}</guid><link>https://example.test/${i.guid}</link><pubDate>${i.pubDate ?? new Date().toUTCString()}</pubDate></item>`)
    .join("")}</channel></rss>`;

/** Every configured source answers `respond(name)`; no request leaves the process. */
function stubFeeds(respond: (name: string) => { status?: number; body: string }) {
  const agents: string[] = [];
  let calls = 0;
  const spy = vi.spyOn(safeFetchModule, "safeFetch").mockImplementation((url: string, init?: { headers?: unknown }) => {
    calls += 1;
    agents.push((init?.headers as Record<string, string>)["User-Agent"]);
    const source = RSS_SOURCES.find((s) => s.url === url);
    const { status = 200, body } = respond(source?.name ?? url);
    return Promise.resolve(new Response(body, { status })) as unknown as ReturnType<typeof safeFetchModule.safeFetch>;
  });
  return { spy, agents, calls: () => calls };
}

function recorder() {
  const events: Array<{ name: string; data: any }> = [];
  return { events, emit: (name: string, data?: unknown) => void events.push({ name, data }), of: (name: string) => events.filter((e) => e.name === name).map((e) => e.data) };
}

const article = (over: Partial<Article>): Article => ({
  guid: "g", title: "t", description: "", link: "https://example.test", pubDate: new Date().toISOString(), source: "BBC World", category: "haber", lat: null, lng: null, ...over
});
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

beforeEach(() => {
  process.env.API_SHARED_SECRET = KEY;
  db.exec("DELETE FROM bookmarks; DELETE FROM events; DELETE FROM articles;");
  setClassifier(null);
});
afterEach(() => vi.restoreAllMocks());

describe("a collection cycle", () => {
  it("announces an off-topic story as outside the theatre, and never as an event", async () => {
    stubFeeds((name) => ({
      body: feedXml(name === "BBC World" ? [
        { title: "Airstrike hits Damascus warehouse", guid: "strike" },
        { title: "Attack on tradition: a Tel Aviv musical reviewed", guid: "review" }
      ] : [])
    }));
    setClassifier({ classify: (s) => Promise.resolve({ score: s.title.startsWith("Airstrike") ? 0.9 : 0.05, model: "fake" }) });
    const io = recorder();

    const result = await runIngestCycle(io);

    expect(result).toMatchObject({ newArticles: 2, newEvents: 1, failedSources: [] });
    expect(io.of("article:new").map((a) => [a.guid, a.inTheatre]).sort()).toEqual([["review", false], ["strike", true]]);
    expect(io.of("event:new").map((e) => e.title)).toEqual(["Airstrike hits Damascus warehouse"]);
    // One reading of severity for the card, the marker and the event log.
    const strike = io.of("article:new").find((a) => a.guid === "strike");
    expect(String(strike?.severity)).toBe(String(io.of("event:new")[0].severity));
    expect(io.of("article:new").find((a) => a.guid === "review")?.severity).toBeNull();
    // Clients draw on article:new, so classification has to be over by then.
    expect(io.events.findIndex((e) => e.name === "event:new")).toBeLessThan(io.events.findIndex((e) => e.name === "article:new"));
  });

  it("is shared by the scan button, which used to skip event extraction", async () => {
    stubFeeds((name) => ({ body: feedXml(name === "Long War Journal" ? [{ title: "Drone strike in Beirut", guid: "b" }] : []) }));
    const res = await request(app).post("/api/feed/refresh").set("X-API-Key", KEY);
    expect(res.body).toMatchObject({ ok: true, newArticles: 1, newEvents: 1 });
  });

  it("joins a running cycle instead of fetching every feed twice", async () => {
    const feeds = stubFeeds(() => ({ body: feedXml([]) }));
    const [a, b] = await Promise.all([runIngestCycle(), runIngestCycle()]);
    expect(a).toBe(b);
    expect(feeds.calls()).toBe(RSS_SOURCES.length);
  });

  it("counts a malformed feed against its source and names it", async () => {
    const before = getFeedMetrics().feed_parse_error_total;
    stubFeeds((name) => ({ body: name === "DW World" ? "<rss><channel><item><title>cut" : feedXml([]) }));
    const result = await runIngestCycle();
    expect(result.failedSources).toEqual(["DW World"]);
    expect(getFeedMetrics().feed_parse_error_total).toBeGreaterThan(before);
    expect(getSourceStats().find((s) => s.name === "DW World")).toMatchObject({ health: "degraded" });
  }, 15_000);

  it("introduces itself honestly and takes a refusal for an answer", async () => {
    const feeds = stubFeeds((name) => (name === "Haaretz EN" ? { status: 403, body: "" } : { body: feedXml([]) }));
    await runIngestCycle();
    expect(feeds.agents.every((ua) => ua.startsWith("Wartracker/") && !/Mozilla/.test(ua))).toBe(true);
    // Once per pass, not again under another name.
    expect(feeds.calls()).toBe(RSS_SOURCES.length + 1);
  }, 15_000);
});

describe("retention", () => {
  it("does not take in a post older than the window, so it cannot return as new", () => {
    expect(saveArticles([article({ guid: "old", pubDate: daysAgo(9) }), article({ guid: "new", pubDate: daysAgo(2) })]).map((a) => a.guid)).toEqual(["new"]);
  });

  it("keeps a bookmarked article past the window and drops the rest", () => {
    const insert = db.prepare("INSERT INTO articles (guid, title, link, pubDate, source, category, createdAt) VALUES (?, ?, '', ?, 'ISW', 'analiz', ?)");
    const saved = insert.run("saved", "Saved", daysAgo(30), daysAgo(30)).lastInsertRowid;
    insert.run("stale", "Stale", daysAgo(30), daysAgo(1));
    db.prepare("INSERT INTO bookmarks (articleId) VALUES (?)").run(saved);
    saveArticles([]);
    expect(db.prepare("SELECT guid FROM articles").all()).toEqual([{ guid: "saved" }]);
  });
});

describe("search", () => {
  beforeEach(() => {
    saveArticles([
      article({ guid: "1", title: "İran'da patlama", source: "Haaretz EN" }),
      article({ guid: "2", title: "Quiet day", source: "Iran Int'l" }),
      article({ guid: "3", title: "Nothing relevant", source: "ISW" })
    ]);
    db.prepare("UPDATE articles SET aiSummary = 'Hürmüz Boğazı kapatıldı.' WHERE guid = '3'").run();
  });
  const find = (search: string) => getArticles({ search }).data.map((a) => a.guid).sort();

  it("folds İ/ı and looks at the source and the Turkish summary", () => {
    expect(find("iran")).toEqual(["1", "2"]);
    expect(find("IRAN")).toEqual(["1", "2"]);
    expect(find("hürmüz")).toEqual(["3"]);
  });
});

describe("scheduling and clocks", () => {
  it("spaces a 45-minute interval evenly", () => {
    const t0 = Date.UTC(2026, 0, 1);
    const runs: number[] = [];
    let last = t0;
    for (let minute = 1; minute <= 180; minute++) {
      if (isDue(last, 45, t0 + minute * 60_000)) {
        runs.push(minute);
        last = t0 + minute * 60_000;
      }
    }
    expect(runs).toEqual([45, 90, 135, 180]);
  });

  it("starts the day at midnight in Istanbul", () => {
    expect(startOfIstanbulDay(new Date("2026-12-29T22:30:00Z")).toISOString()).toBe("2026-12-29T21:00:00.000Z");
    expect(startOfIstanbulDay(new Date("2026-12-29T20:59:00Z")).toISOString()).toBe("2026-12-28T21:00:00.000Z");
  });

  it("announces a level change once, and not the first reading", () => {
    const io = recorder();
    announceThreatChange(io);
    io.events.length = 0;
    for (let i = 0; i < 12; i++) db.prepare("INSERT INTO events (type, title, severity) VALUES ('kritik', ?, '5')").run(`e${i}`);
    announceThreatChange(io);
    announceThreatChange(io);
    expect(io.of("threat:update")).toEqual([expect.objectContaining({ level: 5, label: "KRİTİK ALARM" })]);
  });
});

describe("a response body without a declared length", () => {
  it("is refused while it arrives, before it is all in memory", async () => {
    let sent = 0;
    const server = http.createServer((_req, res) => {
      const chunk = Buffer.alloc(1024 * 1024, 32);
      const push = () => {
        if (res.destroyed || sent >= 40) return void res.end();
        sent += 1;
        res.write(chunk, () => setTimeout(push, 2));
      };
      push();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    vi.spyOn(safeFetchModule, "safeFetch").mockImplementation((target: string) =>
      (target === RSS_SOURCES[0].url ? fetch(url) : Promise.resolve(new Response(feedXml([])))) as unknown as ReturnType<typeof safeFetchModule.safeFetch>);
    const result = await runIngestCycle();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    expect(result.failedSources).toEqual([RSS_SOURCES[0].name]);
    expect(sent).toBeLessThan(40);
  }, 20_000);
});
