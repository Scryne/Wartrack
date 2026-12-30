import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBookmarkStore } from "../useBookmarkStore";
import { useBriefStore } from "../useBriefStore";
import { useDrawStore } from "../useDrawStore";
import { useEventStore } from "../useEventStore";
import { useFeedStore } from "../useFeedStore";
import { useMapStore } from "../useMapStore";
import { useSettingsStore } from "../useSettingsStore";
import { useToastStore } from "../../lib/toast";
import type { Article } from "../../types";

/** What stays on screen when the server says no, says it late, or says nothing. */

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const article = (id: number, extra: Partial<Article> = {}): Article =>
  ({ id, guid: `g${id}`, title: `Haber ${id}`, description: "", link: "https://x.test", pubDate: `2026-12-30T10:${String(id % 60).padStart(2, "0")}:00Z`, source: "BBC World", category: "haber", inTheatre: true, lat: 32, lng: 35, ...extra }) as Article;

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  useToastStore.setState({ toasts: [] });
  useFeedStore.setState({ articles: [], incoming: [], atTop: true, activeTab: "all", searchQuery: "", selectedSource: null, theatreOnly: true, error: null, loading: false, hasMore: true, total: 0 });
});

describe("feed", () => {
  it("drops the answer of a tab that was left", async () => {
    let answerOld!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise((r) => (answerOld = r))).mockResolvedValueOnce(json({ data: [article(2, { category: "savunma" })], total: 1 }));
    const old = useFeedStore.getState().fetchArticles();
    useFeedStore.getState().setTab("savunma");
    await vi.waitFor(() => expect(useFeedStore.getState().articles.map((a) => a.id)).toEqual([2]));
    answerOld(json({ data: [article(1)], total: 1 }));
    await old;
    expect(useFeedStore.getState().articles.map((a) => a.id)).toEqual([2]);
  });

  it("queues a live story while the operator reads further down", () => {
    useFeedStore.setState({ articles: [article(1)], atTop: false });
    useFeedStore.getState().prependArticle(article(5));
    expect(useFeedStore.getState().articles).toHaveLength(1);
    expect(useFeedStore.getState().incoming.map((a) => a.id)).toEqual([5]);
    useFeedStore.getState().showIncoming();
    expect(useFeedStore.getState().articles.map((a) => a.id)).toEqual([5, 1]);
  });

  it("applies the open filters to live stories", () => {
    useFeedStore.setState({ searchQuery: "hürmüz" });
    useFeedStore.getState().prependArticle(article(6));
    useFeedStore.getState().prependArticle(article(7, { aiSummary: "HÜRMÜZ Boğazı kapandı" }));
    useFeedStore.getState().prependArticle(article(8, { title: "hurmuz", inTheatre: false }));
    expect(useFeedStore.getState().articles.map((a) => a.id)).toEqual([7]);
  });

  it("keeps the list when the next page fails, and says so", async () => {
    useFeedStore.setState({ articles: [article(1)] });
    fetchMock.mockResolvedValueOnce(json({}, 500));
    await useFeedStore.getState().loadMore();
    expect(useFeedStore.getState().articles).toHaveLength(1);
    expect(useFeedStore.getState().error).toBeTruthy();
  });
});

describe("bookmarks", () => {
  it("does not empty the list when it cannot be read", async () => {
    useBookmarkStore.setState({ articles: [article(1)], ids: new Set([1]), loaded: true });
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await useBookmarkStore.getState().fetchBookmarks();
    expect(useBookmarkStore.getState()).toMatchObject({ failed: true, articles: [{ id: 1 }] });
  });
  it("takes a refused save back and tells the operator", async () => {
    useBookmarkStore.setState({ articles: [], ids: new Set() });
    fetchMock.mockResolvedValueOnce(json({}, 500));
    expect(await useBookmarkStore.getState().toggle(article(3))).toBe(false);
    expect(useBookmarkStore.getState().ids.has(3)).toBe(false);
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });
});

describe("events", () => {
  it("tells a failed read apart from a quiet day", async () => {
    useEventStore.setState({ events: [], loaded: false, failed: false });
    fetchMock.mockResolvedValueOnce(json({}, 503));
    await useEventStore.getState().fetchEvents();
    expect(useEventStore.getState()).toMatchObject({ failed: true, loaded: false });
    fetchMock.mockImplementation(() => Promise.resolve(json({ data: [], total: 0, clusters: [] })));
    await useEventStore.getState().fetchEvents();
    expect(useEventStore.getState()).toMatchObject({ failed: false, loaded: true });
  });
});

describe("map pins", () => {
  it("keeps the last known dots when they cannot be refreshed", async () => {
    useMapStore.setState({ newsPins: [article(1) as never], failed: false });
    fetchMock.mockResolvedValueOnce(json({}, 500));
    await useMapStore.getState().fetchNewsPins();
    expect(useMapStore.getState().newsPins).toHaveLength(1);
    expect(useMapStore.getState().failed).toBe(true);
  });
});

describe("settings", () => {
  it("changes nothing here when the server refuses", async () => {
    useSettingsStore.setState({ rssInterval: 5 });
    fetchMock.mockResolvedValueOnce(json({}, 500));
    await expect(useSettingsStore.getState().save({ rssInterval: 30 })).rejects.toThrow();
    expect(useSettingsStore.getState().rssInterval).toBe(5);
  });
  it("puts the sound switch back", async () => {
    useSettingsStore.setState({ threatSound: false });
    fetchMock.mockResolvedValueOnce(json({}, 500));
    await useSettingsStore.getState().toggleSound();
    expect(useSettingsStore.getState().threatSound).toBe(false);
    expect(useToastStore.getState().toasts).toHaveLength(1);
  });
});

describe("brief", () => {
  it("keeps the text being read when a refresh fails", async () => {
    fetchMock.mockResolvedValueOnce(json({ brief: "metin", model: "rule", generatedAt: "2026-12-30T10:00:00Z" }));
    await useBriefStore.getState().fetchBrief();
    fetchMock.mockResolvedValueOnce(json({}, 500));
    await useBriefStore.getState().fetchBrief(true);
    expect(useBriefStore.getState()).toMatchObject({ brief: { text: "metin" }, loading: false });
    expect(useBriefStore.getState().error).toBeTruthy();
  });
});

describe("drawings", () => {
  const shape = (id: string) => ({ id, tool: "line" as const, color: "red" as const, points: [[1, 2], [3, 4]] as [number, number][] });
  it("can be undone, cleared and brought back, and outlive the page", () => {
    const draw = useDrawStore.getState();
    draw.addShape(shape("a"));
    draw.addShape(shape("b"));
    draw.undoLast();
    expect(useDrawStore.getState().shapes.map((s) => s.id)).toEqual(["a"]);
    expect(localStorage.getItem("wt-drawings")).toContain('"a"');
    const cleared = draw.clearAll();
    expect(useDrawStore.getState().shapes).toEqual([]);
    draw.restore(cleared);
    expect(useDrawStore.getState().shapes).toHaveLength(1);
  });
});
