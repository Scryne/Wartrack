import { Router, Request, Response } from "express";
import db from "../db";
import { sqliteIsoNow, startOfIstanbulDay } from "../lib/time";
import { withPlace } from "../lib/geoExtract";
import { detectSeverity } from "../lib/severity";
import { autoExtractEvents, eventTimeFromPubDate } from "../services/eventExtraction.service";
import { clusterRecentEvents } from "../services/corroboration.service";
import { computeExplainableThreat } from "../services/threat.service";
import { buildSitRep, formatSitRepMarkdown } from "../services/sitrep.service";
import { announceThreatChange } from "../services/ingest.service";
import { QueryParamError, optionalInt, optionalString } from "../lib/queryParams";

const router = Router();

/* ───────────────── PREPARED STATEMENTS ───────────────── */

const insertEventStmt = db.prepare(`
  INSERT INTO events (articleId, type, title, description, severity, source, lat, lng)
  VALUES (@articleId, @type, @title, @description, @severity, @source, @lat, @lng)
`);

export { autoExtractEvents, eventTimeFromPubDate };

const deleteEventStmt = db.prepare(`DELETE FROM events WHERE id = @id`);

// The one-shot prune of severity < 3 events now lives in migration 3.
// It used to run here at module scope, i.e. on every import.

/* ───────────────── PAYLOAD VALIDATION ───────────────── */

const MAX_TEXT_LENGTH = 2_000;

interface EventPayload {
  type: string;
  title: string;
  description: string | null;
  severity: string;
  source: string | null;
  lat: number | null;
  lng: number | null;
}

/** Previously severity, lat and lng were written through unvalidated. */
function validateEventPayload(body: unknown): { data?: EventPayload; error?: string } {
  if (typeof body !== "object" || body === null) {
    return { error: "Invalid payload." };
  }

  const candidate = body as Record<string, unknown>;
  const type = typeof candidate.type === "string" ? candidate.type.trim() : "";
  const title = typeof candidate.title === "string" ? candidate.title.trim() : "";

  if (!type || !title) {
    return { error: "type and title are required." };
  }
  if (type.length > 64 || title.length > MAX_TEXT_LENGTH) {
    return { error: "type or title is too long." };
  }

  const description =
    typeof candidate.description === "string"
      ? candidate.description.trim().slice(0, MAX_TEXT_LENGTH)
      : null;
  const source =
    typeof candidate.source === "string" ? candidate.source.trim().slice(0, 128) : null;

  let severity: number;
  if (candidate.severity === undefined || candidate.severity === null) {
    severity = detectSeverity(title);
  } else {
    severity = Number(candidate.severity);
    if (!Number.isInteger(severity) || severity < 1 || severity > 5) {
      return { error: "severity must be an integer between 1 and 5." };
    }
  }

  // Coordinates are optional, but must be a valid pair within real bounds.
  const hasLat = candidate.lat !== undefined && candidate.lat !== null;
  const hasLng = candidate.lng !== undefined && candidate.lng !== null;

  if (hasLat !== hasLng) {
    return { error: "lat and lng must be provided together." };
  }

  let lat: number | null = null;
  let lng: number | null = null;

  if (hasLat && hasLng) {
    lat = Number(candidate.lat);
    lng = Number(candidate.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      return { error: "lat must be between -90 and 90." };
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      return { error: "lng must be between -180 and 180." };
    }
  }

  return {
    data: { type, title, description, severity: String(severity), source, lat, lng }
  };
}

/* ───────────────── GET /api/events ───────────────── */

router.get("/", (req: Request, res: Response) => {
  try {
    const limit = optionalInt(req.query.limit, "limit", { fallback: 50, min: 1, max: 200 });
    const offset = optionalInt(req.query.offset, "offset", {
      fallback: 0,
      min: 0,
      max: 1_000_000
    });

    const conditions: string[] = [];
    const params: Record<string, unknown> = {};

    const type = optionalString(req.query.type, "type");
    if (type !== undefined) {
      conditions.push("type = @type");
      params.type = type;
    }

    const severity = optionalString(req.query.severity, "severity");
    if (severity !== undefined) {
      conditions.push("severity = @severity");
      params.severity = severity;
    }

    // minSeverity used to bind Number("abc") === NaN, which SQLite compares as
    // NULL: the filter matched nothing and the caller got an empty list with a
    // 200, indistinguishable from "no such events".
    if (req.query.hours !== undefined) {
      const hours = optionalInt(req.query.hours, "hours", { fallback: 24, min: 1, max: 168 });
      conditions.push("createdAt > @since");
      params.since = new Date(Date.now() - hours * 3_600_000).toISOString();
    }

    if (req.query.minSeverity !== undefined) {
      conditions.push("CAST(severity AS INTEGER) >= @minSeverity");
      params.minSeverity = optionalInt(req.query.minSeverity, "minSeverity", {
        fallback: 1,
        min: 1,
        max: 5
      });
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const rows = db
      .prepare(
        `SELECT events.*, (SELECT link FROM articles a WHERE a.id = events.articleId) AS link
         FROM events ${where}
         ORDER BY createdAt DESC, id DESC
         LIMIT @limit OFFSET @offset`
      )
      .all({ ...params, limit, offset });

    const totalRow = db
      .prepare(`SELECT COUNT(*) as total FROM events ${where}`)
      .get(params) as { total: number };

    res.json({ data: rows.map(withPlace), total: totalRow.total, limit, offset });
  } catch (err) {
    if (err instanceof QueryParamError) {
      res.status(400).json({ message: err.message });
      return;
    }
    console.error("[EVENTS] GET error:", err);
    res.status(500).json({ message: "Events could not be retrieved." });
  }
});

/* ───────────────── POST /api/events ───────────────── */

router.post("/", (req: Request, res: Response) => {
  try {
    const validation = validateEventPayload(req.body);
    if (!validation.data) {
      res.status(400).json({ message: validation.error });
      return;
    }

    const result = insertEventStmt.run({
      articleId: null,
      ...validation.data,
    });

    const inserted = withPlace(
      db.prepare("SELECT * FROM events WHERE id = ?").get(result.lastInsertRowid)
    );

    // Emit via socket
    const io = req.app.get("io");
    if (io) {
      io.emit("event:new", inserted);
      io.emit("stats:update");
      announceThreatChange(io);
    }

    res.status(201).json(inserted);
  } catch (err) {
    console.error("[EVENTS] POST error:", err);
    res.status(500).json({ message: "Event could not be created." });
  }
});

/* ───────────────── DELETE /api/events/:id ───────────────── */

router.delete("/:id", (req: Request, res: Response) => {
  try {
    // DELETE /api/events/abc bound NaN and reported "Event not found", telling
    // the caller the id was valid but absent. It was never a valid id.
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ message: "Event id is invalid." });
      return;
    }

    const result = deleteEventStmt.run({ id });
    if (result.changes === 0) {
      res.status(404).json({ message: "Event not found." });
      return;
    }

    const io = req.app.get("io");
    if (io) {
      io.emit("event:deleted", { id });
      io.emit("stats:update");
      announceThreatChange(io);
    }

    res.json({ ok: true });
  } catch (err) {
    console.error("[EVENTS] DELETE error:", err);
    res.status(500).json({ message: "Event could not be deleted." });
  }
});

/* ───────────────── POST /api/events/auto ───────────────── */

router.post("/auto", (req: Request, res: Response) => {
  try {
    const io = req.app.get("io");
    const created = autoExtractEvents(io);
    res.json({ ok: true, created });
  } catch (err) {
    console.error("[EVENTS] POST /auto error:", err);
    res.status(500).json({ message: "Auto-extraction failed." });
  }
});

/* ───────────────── GET /api/events/threat-analysis ───────────────── */

router.get("/threat-analysis", (_req: Request, res: Response) => {
  try {
    const analysis = computeExplainableThreat();
    res.json(analysis);
  } catch (err) {
    console.error("[EVENTS] GET /threat-analysis error:", err);
    res.status(500).json({ message: "Threat analysis could not be computed." });
  }
});

/* ───────────────── GET /api/events/clusters ───────────────── */

router.get("/clusters", (req: Request, res: Response) => {
  try {
    const hours = optionalInt(req.query.hours, "hours", { fallback: 24, min: 1, max: 168 });
    const clusters = clusterRecentEvents(hours);
    res.json({
      hours,
      totalClusters: clusters.length,
      clusters
    });
  } catch (err) {
    if (err instanceof QueryParamError) {
      return res.status(400).json({ message: err.message });
    }
    console.error("[EVENTS] GET /clusters error:", err);
    return res.status(500).json({ message: "Event clusters could not be generated." });
  }
});

/* ───────────────── GET /api/events/timeline ───────────────── */

router.get("/timeline", (req: Request, res: Response) => {
  try {
    const hours = optionalInt(req.query.hours, "hours", { fallback: 24, min: 1, max: 168 });
    const cutoffIso = new Date(Date.now() - hours * 3_600_000).toISOString();

    const rows = db
      .prepare(
        `SELECT strftime('%Y-%m-%dT%H:00:00.000Z', createdAt) as bucket,
                COUNT(*) as count,
                MAX(CAST(severity AS INTEGER)) as maxSeverity
         FROM events
         WHERE createdAt > ?
         GROUP BY bucket
         ORDER BY bucket ASC`
      )
      .all(cutoffIso) as { bucket: string; count: number; maxSeverity: number }[];

    res.json({
      hours,
      timeline: rows
    });
  } catch (err) {
    if (err instanceof QueryParamError) {
      return res.status(400).json({ message: err.message });
    }
    console.error("[EVENTS] GET /timeline error:", err);
    return res.status(500).json({ message: "Timeline could not be generated." });
  }
});

/* ───────────────── GET /api/events/sitrep ───────────────── */

router.get("/sitrep", (req: Request, res: Response) => {
  try {
    const hours = optionalInt(req.query.hours, "hours", { fallback: 24, min: 1, max: 168 });
    const format = optionalString(req.query.format, "format")?.toLowerCase() === "json" ? "json" : "markdown";
    const report = buildSitRep(hours);
    if (format === "json") return res.json(report);

    const stamp = report.generatedAt.slice(0, 16).replace(/[:T]/g, "-");
    res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="wartracker-durum-raporu-${stamp}.md"`);
    return res.send(formatSitRepMarkdown(report));
  } catch (err) {
    if (err instanceof QueryParamError) {
      return res.status(400).json({ message: err.message });
    }
    console.error("[EVENTS] GET /sitrep error:", err);
    return res.status(500).json({ message: "SitRep could not be generated." });
  }
});

/* ───────────────── GET /api/events/stats ───────────────── */

router.get("/stats", (_req: Request, res: Response) => {
  try {
    const todayArticles = db
      .prepare("SELECT COUNT(*) as cnt FROM articles WHERE createdAt >= ?")
      .get(startOfIstanbulDay().toISOString()) as { cnt: number };

    const last24hEvents = db
      .prepare(`SELECT COUNT(*) as cnt FROM events WHERE createdAt > ${sqliteIsoNow("-1 day")}`)
      .get() as { cnt: number };

    const totalPins = db
      .prepare("SELECT COUNT(*) as cnt FROM pins")
      .get() as { cnt: number };

    const summarizedArticles = db
      .prepare("SELECT COUNT(*) as cnt FROM articles WHERE aiSummary IS NOT NULL AND aiSummary != ''")
      .get() as { cnt: number };

    res.json({
      articles: todayArticles.cnt,
      events: last24hEvents.cnt,
      pins: totalPins.cnt,
      summaries: summarizedArticles.cnt,
    });
  } catch (err) {
    console.error("[EVENTS] GET /stats error:", err);
    res.status(500).json({ message: "Stats could not be retrieved." });
  }
});

export default router;
