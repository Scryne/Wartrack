import { describe, expect, it } from "vitest";
import { findAll, findWordStarts, fold } from "../fold";
import { matchedKeywords, watchedFirst } from "../watch";
import { areaOf } from "../areas";
import { situationHeadline } from "../headline";
import { formatAgo, formatMoment, formatRelativeTime, istanbulMidnights } from "../time";
import { parseBrief } from "../brief";
import { parseCustomStream, PRESET_CHANNELS } from "../streams";
import type { ThreatAnalysis } from "../../stores/useEventStore";
import type { Event } from "../../types";

describe("fold", () => {
  it("makes every Turkish i the same letter and keeps positions", () => {
    expect(fold("İRAN ırmağı")).toBe("iran irmagi");
    expect(fold("İran’ın Şam")).toHaveLength("İran’ın Şam".length);
  });
  it("finds the start of a word, not the middle", () => {
    expect(findWordStarts("Iranian ships", ["İran"])).toEqual([{ start: 0, end: 4 }]);
    expect(findWordStarts("moving toward peace", ["war"])).toEqual([]);
  });
  it("wants the whole word for short terms", () => {
    expect(findWordStarts("the same day", ["Şam"])).toEqual([]);
    expect(findWordStarts("Şam yakınında", ["sam"])).toHaveLength(1);
  });
  it("finds every occurrence of a search", () => {
    expect(findAll("Gaza, gaza", "GAZA")).toHaveLength(2);
    expect(findAll("Gaza", "  ")).toEqual([]);
  });
});

describe("watch words", () => {
  it("reads a Turkish word in an English headline", () => {
    expect(matchedKeywords({ title: "Tanker hit in Strait of Hormuz" }, ["Hürmüz", "Gazze"])).toEqual(["Hürmüz"]);
  });
  it("reads the Turkish summary too", () => {
    expect(matchedKeywords({ title: "x", aiSummary: "İsrail’in açıklaması" }, ["israil"])).toEqual(["israil"]);
  });
});

describe("areas", () => {
  it.each([
    ["Tel Aviv", 32.08, 34.78, "levant"],
    ["Eilat", 29.55, 34.95, "levant"],
    ["Tehran", 35.69, 51.39, "irak-iran"],
    ["Baghdad", 33.3, 44.4, "irak-iran"],
    ["Bushehr", 28.9, 50.8, "irak-iran"],
    ["Hormuz", 26.5, 56.25, "korfez"],
    ["Riyadh", 24.69, 46.72, "korfez"],
    ["Hodeidah", 14.8, 42.95, "kizildeniz"],
    ["Ankara", 39.9, 32.8, "diger"]
  ])("%s", (_name, lat, lng, area) => {
    // Bushehr sits on the Gulf shore; either answer reads right.
    const got = areaOf(lat, lng);
    if (_name === "Bushehr") expect(["irak-iran", "korfez"]).toContain(got);
    else expect(got).toBe(area);
  });
  it("puts an unplaced event under Diğer", () => {
    expect(areaOf(null, null)).toBe("diger");
  });
});

describe("the situation sentence", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  const threat = (day: number, hour = 0, all = day): ThreatAnalysis =>
    ({ metrics: { criticalEventsLast1h: hour, criticalEventsLast24h: day, totalEventsLast24h: all } }) as ThreatAnalysis;
  const event = (id: number, lat: number, lng: number, severity = 4): Event =>
    ({ id, lat, lng, severity, title: "t", createdAt: "2026-12-30T10:00:00Z" }) as unknown as Event;

  it("says when there is nothing, and does not call silence an analysis", () => {
    expect(situationHeadline(null, [], now)).toBe("Durum hesaplanıyor");
    expect(situationHeadline(threat(0), [], now)).toBe("Son 24 saatte bölgede olay yok");
    expect(situationHeadline(threat(0, 0, 5), [], now)).toMatch(/kritik olay yok, 5 düşük/);
  });
  it("names the busiest area and how much of the total it holds", () => {
    const events = [event(1, 32, 34.8), event(2, 32, 34.8), event(3, 26.5, 56.2)];
    expect(situationHeadline(threat(3), events, now)).toBe("Son 24 saatte 3 kritik olay, çoğu Levant’ta");
    expect(situationHeadline(threat(2, 1), events.slice(0, 2), now)).toBe("Son 24 saatte 2 kritik olay, hepsi Levant’ta; 1 tanesi son bir saatte");
  });
});

describe("times are Istanbul times", () => {
  const now = Date.parse("2026-12-30T00:30:00Z"); // 03:30 in Istanbul
  it("changes day at Istanbul's midnight", () => {
    expect(formatMoment("2026-12-29T21:05:00Z", now)).toBe("00:05");
    expect(formatMoment("2026-12-29T20:55:00Z", now)).toBe("dün 23:55");
    expect(istanbulMidnights(now - 86_400_000, now)).toEqual([Date.parse("2026-12-29T21:00:00Z")]);
  });
  it("never says a negative or a NaN", () => {
    expect(formatRelativeTime("2026-12-30T05:00:00Z", now)).toBe("şimdi");
    expect(formatAgo("bozuk", now)).toBe("—");
    expect(formatAgo("2026-12-29T22:30:00Z", now)).toBe("2 saat önce");
  });
});

describe("parseBrief", () => {
  it("splits the server's three sections", () => {
    const sections = parseBrief("## SON 6 SAATİN ÖZETİ\n- Bir.\n2. İki.\n\n## KRİTİK GELİŞME\nÜç.\n\n## TREND ANALİZİ\nDört.");
    expect(sections.map((s) => [s.key, s.bullets, s.paragraphs])).toEqual([
      ["summary", ["Bir.", "İki."], []],
      ["critical", [], ["Üç."]],
      ["trend", [], ["Dört."]]
    ]);
  });
});

describe("custom broadcast links", () => {
  it.each([
    ["HvZt-nh9sGg", "/embed/HvZt-nh9sGg?"],
    ["https://youtu.be/HvZt-nh9sGg?t=5", "/embed/HvZt-nh9sGg?"],
    ["youtube.com/watch?v=HvZt-nh9sGg", "/embed/HvZt-nh9sGg?"],
    ["https://www.youtube.com/live/HvZt-nh9sGg", "/embed/HvZt-nh9sGg?"],
    ["https://www.youtube.com/channel/UCknLrEdhRCp1aegoMqRaCZg", "live_stream?channel=UCknLrEdhRCp1aegoMqRaCZg&"]
  ])("plays %s", (input, expected) => {
    const stream = parseCustomStream(input);
    expect(stream?.embedUrl).toContain(expected);
    expect(stream?.embedUrl).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\//);
  });
  it.each(["", "https://example.com/x", "javascript:alert(1)", "https://youtube.com.evil.test/watch?v=HvZt-nh9sGg", "https://www.youtube.com/@dwnews"])(
    "refuses %s instead of playing something else",
    (input) => expect(parseCustomStream(input)).toBeNull()
  );
  it("keeps the eight presets", () => {
    expect(PRESET_CHANNELS).toHaveLength(8);
    expect(new Set(PRESET_CHANNELS.map((c) => c.id)).size).toBe(8);
  });
});

describe("watchedFirst", () => {
  it("lifts watched articles and keeps the order inside each half", () => {
    const list = ["Cairo talks", "Tanker near Hormuz", "Baghdad summit", "Hormuz traffic"].map((title) => ({ title }));
    expect(watchedFirst(list, ["Hürmüz"]).map((a) => a.title)).toEqual(["Tanker near Hormuz", "Hormuz traffic", "Cairo talks", "Baghdad summit"]);
    expect(watchedFirst(list, [])).toEqual(list);
  });
});
