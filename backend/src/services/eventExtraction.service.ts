import db from "../db";
import { sqliteIsoNow } from "../lib/time";
import { EVENT_SEVERITY, detectSeverity, eventTypeFor } from "../lib/severity";
import { withPlace } from "../lib/geoExtract";
import { THEATRE_SQL } from "./relevance.service";

export interface Emitter {
  emit: (event: string, data?: unknown) => void;
}

// Auto-extracted events are dated by when the source says it happened, not by
// when this process read the feed. Ingestion time made every backlog look like
// a live attack: after the dashboard had been off for a month, one catch-up RSS
// cycle dated 33 old stories "last hour" and the threat meter read 5 / KRİTİK.
//
// INSERT OR IGNORE: events.articleId carries a UNIQUE partial index, so an
// article already linked is skipped instead of aborting the batch.
const insertAutoEventStmt = db.prepare(`
  INSERT OR IGNORE INTO events (articleId, type, title, description, severity, source, lat, lng, createdAt)
  VALUES (@articleId, @type, @title, @description, @severity, @source, @lat, @lng, @createdAt)
`);

const pendingArticlesStmt = db.prepare(`
  SELECT id, title, description, source, lat, lng, pubDate
  FROM articles
  WHERE createdAt > ${sqliteIsoNow("-2 days")}
    -- Only stories placed in the theatre become events. Keyword severity on
    -- world feeds turned "hits back at Trump attack" (a museum dispute in
    -- Washington) into a regional conflict event.
    AND ${THEATRE_SQL}
    AND NOT EXISTS (SELECT 1 FROM events e WHERE e.articleId = articles.id)
`);

const eventByIdStmt = db.prepare("SELECT * FROM events WHERE id = ?");

/** An article's publication time, never later than now (feeds misdate items). */
export function eventTimeFromPubDate(pubDate: string | null, now: Date = new Date()): string {
  const nowIso = now.toISOString();
  if (!pubDate) return nowIso;
  const parsed = new Date(pubDate);
  if (Number.isNaN(parsed.getTime())) return nowIso;
  const iso = parsed.toISOString();
  return iso < nowIso ? iso : nowIso;
}

interface PendingArticle {
  id: number;
  title: string;
  description: string | null;
  source: string;
  lat: number | null;
  lng: number | null;
  pubDate: string | null;
}

/** Turn recent theatre stories that report an incident into events. */
export function autoExtractEvents(io?: Emitter): number {
  const articles = pendingArticlesStmt.all() as PendingArticle[];
  const inserted: unknown[] = [];

  // One transaction for the whole batch: a partial apply would otherwise
  // leave the caller with no record of where it stopped.
  db.transaction(() => {
    for (const article of articles) {
      const severity = detectSeverity(article.title, article.description);
      if (severity < EVENT_SEVERITY) continue;

      const result = insertAutoEventStmt.run({
        articleId: article.id,
        type: eventTypeFor(severity, `${article.title} ${article.description ?? ""}`),
        title: article.title,
        description: article.description ?? null,
        severity: String(severity),
        source: article.source ?? null,
        lat: article.lat ?? null,
        lng: article.lng ?? null,
        createdAt: eventTimeFromPubDate(article.pubDate)
      });
      if (result.changes > 0) inserted.push(withPlace(eventByIdStmt.get(result.lastInsertRowid)));
    }
  })();

  if (io && inserted.length > 0) {
    for (const event of inserted) io.emit("event:new", event);
    io.emit("stats:update");
  }

  console.info(`[EVENTS] ${articles.length} haberden ${inserted.length} yeni olay çıkarıldı`);
  return inserted.length;
}
