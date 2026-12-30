import { fetchAllFeeds, getArticlesByIds } from "./rss.service";
import { classifyPendingArticles } from "./relevance.service";
import { autoExtractEvents, type Emitter } from "./eventExtraction.service";
import { computeExplainableThreat } from "./threat.service";

export interface IngestResult {
  sourcesScanned: number;
  newArticles: number;
  newEvents: number;
  /** Names of the sources that gave nothing this cycle. */
  failedSources: string[];
}

let running: Promise<IngestResult> | null = null;
let lastCompletedAt: string | null = null;
let lastThreatLevel: number | null = null;

/** Tell clients the level changed; they decide whether that deserves a sound. */
export function announceThreatChange(io?: Emitter): void {
  const { threatLevel, threatLabel } = computeExplainableThreat();
  const previous = lastThreatLevel;
  lastThreatLevel = threatLevel;
  if (previous !== null && previous !== threatLevel) {
    io?.emit("threat:update", { level: threatLevel, label: threatLabel, previous });
  }
}

async function runCycle(io?: Emitter): Promise<IngestResult> {
  const result = await fetchAllFeeds();

  // Topic relevance before anything is announced or extracted: an off-topic
  // story placed in the theatre by the gazetteer used to appear on the map and
  // vanish on reload. A classifier outage must not stop ingestion, so
  // unclassified rows count as relevant and are retried next cycle.
  try {
    const relevance = await classifyPendingArticles();
    if (relevance.classified > 0) {
      console.info(
        `[RELEVANCE] ${relevance.classified} haber sınıflandı, ${relevance.offTopic} konu dışı, ${relevance.removedEventIds.length} olay kaldırıldı.`
      );
    }
    for (const id of relevance.removedEventIds) io?.emit("event:deleted", { id });
  } catch (err) {
    console.error("[RELEVANCE] Sınıflama turu başarısız:", err);
  }

  const newEvents = autoExtractEvents(io);

  for (const article of getArticlesByIds(result.insertedArticles.map((a) => a.id as number))) {
    io?.emit("article:new", article);
  }
  lastCompletedAt = new Date().toISOString();
  io?.emit("feed:refreshed", {
    count: result.newArticles,
    events: newEvents,
    sources: result.sourcesScanned,
    failedSources: result.failedSources,
    at: lastCompletedAt
  });
  io?.emit("stats:update");
  announceThreatChange(io);

  return { sourcesScanned: result.sourcesScanned, newArticles: result.newArticles, newEvents, failedSources: result.failedSources };
}

/**
 * One full collection cycle: fetch, classify, extract, announce.
 *
 * The scheduler and the "scan now" button share it, and share a running cycle:
 * a manual scan used to skip classification and event extraction, and could
 * run beside a scheduled one.
 */
export function runIngestCycle(io?: Emitter): Promise<IngestResult> {
  running ??= runCycle(io).finally(() => {
    running = null;
  });
  return running;
}

export function getIngestStatus(): { running: boolean; lastCompletedAt: string | null } {
  return { running: running !== null, lastCompletedAt };
}
