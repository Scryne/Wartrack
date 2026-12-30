import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import db from "../src/db";
import { extractGeoFromText } from "../src/lib/geoExtract";
import { validateTurkishOutput } from "../src/lib/languageGuard";
import { isPrivateOrReservedIpv4, isPrivateOrReservedIpv6 } from "../src/lib/ssrfGuard";
import { listBackups, restoreBackup, rotateBackups } from "../src/services/backup.service";
import { clusterRecentEvents, extractTokens, resolveIndependentSourceCount } from "../src/services/corroboration.service";
import { computeReliability } from "../src/services/reliability.service";
import { buildSitRep, formatSitRepMarkdown } from "../src/services/sitrep.service";
import { MAX_SUMMARY_ATTEMPTS, getUnsummarized, summarizeArticle } from "../src/services/summarize.service";
import { computeExplainableThreat } from "../src/services/threat.service";
import { TEST_SCRATCH_DIR } from "./testPaths";

/** One test per defect found in the 2026-12-30 audit (docs/denetim-2026-12-30.md). */

const KEY = "test-shared-secret-0123456789";
const app = createApp(["http://localhost:5173"]);
const emitted: Array<{ name: string; data: any }> = [];
app.set("io", { emit: (name: string, data?: unknown) => void emitted.push({ name, data }) });

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
const addEvent = (title: string, source: string, over: { severity?: string; lat?: number; lng?: number; at?: string; articleId?: number } = {}) =>
  Number(
    db
      .prepare("INSERT INTO events (articleId, type, title, severity, source, lat, lng, createdAt) VALUES (?, 'kritik', ?, ?, ?, ?, ?, ?)")
      .run(over.articleId ?? null, title, over.severity ?? "4", source, over.lat ?? null, over.lng ?? null, over.at ?? minutesAgo(30)).lastInsertRowid
  );
const addArticle = (guid: string) =>
  Number(
    db
      .prepare("INSERT INTO articles (guid, title, link, pubDate, source, category, lat, lng) VALUES (?, ?, '', ?, 'ISW', 'analiz', 32, 35)")
      .run(guid, `Story ${guid}`, minutesAgo(5)).lastInsertRowid
  );

beforeEach(() => {
  process.env.API_SHARED_SECRET = KEY;
  emitted.length = 0;
  db.exec("DELETE FROM bookmarks; DELETE FROM events; DELETE FROM articles; DELETE FROM pins;");
});

describe("corroboration counts independent sources", () => {
  const report = (source: string, title: string) => ({ source, title, description: null });

  it("does not read Sanaa as the Syrian agency SANA, or 'tassel' as TASS", () => {
    expect(resolveIndependentSourceCount([report("BBC World", "Strike in Sanaa"), report("ISW", "Sanaa airport hit")]).independentCount).toBe(2);
    expect(resolveIndependentSourceCount([report("DW World", "A tassel"), report("NPR World", "Two tassels")]).independentCount).toBe(2);
  });

  it("still folds two reports that cite one agency into one source", () => {
    expect(resolveIndependentSourceCount([report("DW World", "Blast, SANA says"), report("NPR World", "SANA: blast")]).independentCount).toBe(1);
  });

  it("does not place a SAM battery in Damascus", () => {
    expect(extractTokens("SAM battery destroyed near Tabriz").has("__loc_damascus__")).toBe(false);
    expect(extractTokens("Şam'da patlama").has("__loc_damascus__")).toBe(true);
  });

  it("never calls one outlet's report corroborated", () => {
    for (let i = 0; i < 3; i++) addEvent(`Lone report ${i}`, "ISW", { lat: 30 + i * 2, lng: 35 });
    const threat = computeExplainableThreat();
    expect(threat.metrics.corroboratedClustersCount).toBe(0);
    expect(threat.drivers.map((d) => d.factor)).not.toContain("CORROBORATED_EVIDENCE");
    expect(clusterRecentEvents(24)[0].summary).toMatch(/^Tek kaynak bildiriyor/);
  });

  it("adds to reliability only for other sources", () => {
    const base = { source: "ISW", title: "x", pubDate: minutesAgo(5) };
    const alone = computeReliability({ ...base, corroborationCount: 1 });
    const three = computeReliability({ ...base, corroborationCount: 3 });
    expect(alone.reliabilitySignals.join()).toContain("Başka kaynakta henüz görülmedi");
    expect(three.reliabilityScore - alone.reliabilityScore).toBe(10);
  });
});

describe("situation report", () => {
  it("counts every event in the window, not the hundred it lists", () => {
    const insert = db.prepare("INSERT INTO events (type, title, severity, source, createdAt) VALUES ('kritik', ?, '4', 'ISW', ?)");
    db.transaction(() => {
      for (let i = 0; i < 130; i++) insert.run(`now ${i}`, minutesAgo(60));
      for (let i = 0; i < 120; i++) insert.run(`before ${i}`, minutesAgo(60 * 30));
    })();
    const report = buildSitRep(24);
    expect(report).toMatchObject({ eventsCount: 130, priorEventsCount: 120, criticalEventsCount: 130 });
    const text = formatSitRepMarkdown(report);
    expect(text).toContain("| Olay | 130 | 120 | +10 |");
    expect(text).toContain("Listelenmeyen: 30 olay");
  });

  it("keeps feed text from becoming markup", () => {
    addEvent("Strike [x](javascript:alert(1)) <b>now</b>", "ISW");
    const text = formatSitRepMarkdown(buildSitRep(24));
    expect(text).not.toContain("[x](javascript");
    expect(text).not.toContain("<b>");
  });
});

describe("summaries that keep failing", () => {
  it("leave the queue after a few rejected tries, but not after an outage", async () => {
    const id = addArticle("stubborn");
    // Nothing listens on the test OLLAMA_URL: an outage.
    await summarizeArticle(id, "text");
    expect(getUnsummarized(5).map((a) => a.id)).toEqual([id]);

    vi.stubGlobal("fetch", () => Promise.resolve(new Response(JSON.stringify({ response: "The army said the strike hit the port." }))));
    try {
      for (let i = 0; i < MAX_SUMMARY_ATTEMPTS; i++) expect((await summarizeArticle(id, "text")).reason).toBe("rejected");
    } finally {
      vi.unstubAllGlobals();
    }
    expect(getUnsummarized(5)).toEqual([]);
  });

  it("are generated once for callers that arrive while one is being written", async () => {
    const id = addArticle("joined");
    let release = () => {};
    let calls = 0;
    vi.stubGlobal("fetch", () => {
      calls += 1;
      return new Promise((resolve) => {
        release = () => resolve(new Response(JSON.stringify({ response: "İsrail ordusu Gazze'ye hava saldırısı düzenledi ve üç kişi öldü." })));
      });
    });
    try {
      const first = summarizeArticle(id, "Israeli strike in Gaza");
      await vi.waitFor(() => expect(calls).toBe(1));
      const second = summarizeArticle(id, "Israeli strike in Gaza");
      release();
      const [a, b] = await Promise.all([first, second]);
      expect(a.summary).toBe(b.summary);
      expect(a.model).toBe("ollama");
      expect(calls).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("are not Turkish failures: ı, and 'para', pass the language check", () => {
    expect(validateTurkishOutput("ABD, İran'a yönelik saldırısını durdurdu ve para akışını kesti.").valid).toBe(true);
    expect(validateTurkishOutput("The army said the strike hit the port.").valid).toBe(false);
  });
});

describe("addresses and places", () => {
  it.each(["198.18.0.1", "198.19.255.255", "192.88.99.1"])("treats %s as reserved", (ip) => expect(isPrivateOrReservedIpv4(ip)).toBe(true));
  it.each(["ff02::1", "64:ff9b::a00:1", "2002:a00:1::", "100::1", "fec0::1"])("treats %s as reserved", (ip) => expect(isPrivateOrReservedIpv6(ip)).toBe(true));
  it("still allows public addresses", () => {
    expect(isPrivateOrReservedIpv4("198.20.0.1")).toBe(false);
    expect(isPrivateOrReservedIpv6("2606:4700::1111")).toBe(false);
  });
  it("knows Amman", () => expect(extractGeoFromText("Protest in Amman, Jordan")).toEqual([31.9539, 35.9106]));
});

describe("backups", () => {
  const dir = path.join(TEST_SCRATCH_DIR, "audit-backups");
  beforeEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
  });

  it("keep the newest of each recent day beside the hourly ones", () => {
    const start = Date.UTC(2026, 5, 10, 23, 0);
    for (let hour = 0; hour < 24 * 4; hour++) {
      const at = new Date(start - hour * 3_600_000);
      const file = path.join(dir, `wartracker-backup-${at.toISOString().replace(/[:.]/g, "-")}.db`);
      fs.writeFileSync(file, "x");
      fs.utimesSync(file, at, at);
    }
    rotateBackups(dir, 7, 3);
    const kept = listBackups(dir).map((b) => b.createdAt.slice(0, 13));
    expect(kept).toHaveLength(9);
    expect(kept.slice(-2)).toEqual(["2026-06-09T23", "2026-06-08T23"]);
  });

  it("roll back to a database that still has its newest, uncheckpointed rows", () => {
    const target = path.join(dir, "live.db");
    const live = new Database(target);
    live.pragma("journal_mode = WAL");
    live.exec("CREATE TABLE t (v TEXT)");
    live.pragma("wal_checkpoint(TRUNCATE)");
    live.pragma("wal_autocheckpoint = 0");
    live.exec("INSERT INTO t VALUES ('only in the wal')");
    // What a crashed process leaves: the main file and an unapplied -wal.
    const crashed = path.join(dir, "crashed.db");
    fs.copyFileSync(target, crashed);
    fs.copyFileSync(`${target}-wal`, `${crashed}-wal`);
    live.close();

    const backup = path.join(dir, "wartracker-backup-ok.db");
    const source = new Database(backup);
    source.exec("CREATE TABLE t (v TEXT)");
    source.close();

    const real = fs.copyFileSync.bind(fs);
    const spy = vi.spyOn(fs, "copyFileSync").mockImplementation((from, to) => {
      if (String(from) === backup) throw new Error("disk full");
      real(from, to);
    });
    try {
      expect(() => restoreBackup(backup, crashed, { allowedBackupDir: dir })).toThrow("disk full");
    } finally {
      spy.mockRestore();
    }
    const after = new Database(crashed);
    expect(after.prepare("SELECT v FROM t").all()).toEqual([{ v: "only in the wal" }]);
    after.close();
  });
});

describe("API contract", () => {
  const send = (method: "post" | "put" | "delete", url: string) => request(app)[method](url).set("X-API-Key", KEY);
  const pin = { lat: 32, lng: 35, title: "İşaret", description: "", category: "info" };

  it("reports pin errors in `message` like every other route", async () => {
    expect((await send("put", "/api/pins/999999").send(pin)).body.message).toMatch(/not found/i);
    expect((await send("delete", "/api/pins/999999")).body.message).toMatch(/not found/i);
  });

  it("deletes every pin at once, only when asked in so many words", async () => {
    await send("post", "/api/pins").send(pin);
    await send("post", "/api/pins").send(pin);
    expect((await send("delete", "/api/pins")).status).toBe(400);
    expect((await send("delete", "/api/pins?all=1")).body).toEqual({ success: true, deleted: 2 });
    expect(emitted.map((e) => e.name)).toContain("pins:cleared");
  });

  it("tells open dashboards which event was deleted", async () => {
    const id = addEvent("Gone", "ISW");
    await send("delete", `/api/events/${id}`);
    expect(emitted).toContainEqual({ name: "event:deleted", data: { id } });
  });

  it("rejects a boolean setting that is not one, and announces changes in one shape", async () => {
    expect((await send("put", "/api/settings/threat.sound").send({ value: "loud" })).status).toBe(400);
    await send("put", "/api/settings/threat.sound").send({ value: "true" });
    await send("put", "/api/settings").send({ "threat.sound": "false" });
    expect(emitted.filter((e) => e.name === "settings:updated").map((e) => e.data)).toEqual([{ "threat.sound": "true" }, { "threat.sound": "false" }]);
  });

  it("limits events to a window and links each to its story", async () => {
    const articleId = addArticle("linked");
    db.prepare("UPDATE articles SET link = 'https://example.test/a' WHERE id = ?").run(articleId);
    addEvent("Recent", "ISW", { articleId });
    addEvent("Old", "ISW", { at: minutesAgo(60 * 50) });
    const res = await request(app).get("/api/events?hours=48");
    expect(res.body.data.map((e: any) => [e.title, e.link])).toEqual([["Recent", "https://example.test/a"]]);
  });

  it("does not claim calm when the news stopped but the events did not", async () => {
    addEvent("Drone strike on the port", "ISW");
    const res = await send("post", "/api/brief").send({ force: true });
    expect(res.body.model).toBe("none");
    expect(res.body.brief).toContain("Drone strike on the port");
  });
});
