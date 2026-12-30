import db from "../db";
import { CRITICAL_SEVERITY } from "../lib/severity";
import { formatIstanbul } from "../lib/time";
import { clusterRecentEvents, isCorroborated, type CorroboratedCluster } from "./corroboration.service";
import { computeExplainableThreat, type ExplainableThreatAnalysis } from "./threat.service";

interface SitRepEvent {
  id: number;
  articleId: number | null;
  type: string;
  title: string;
  description: string | null;
  severity: string;
  source: string | null;
  lat: number | null;
  lng: number | null;
  createdAt: string;
}

interface SitRepPin {
  id: number;
  lat: number;
  lng: number;
  title: string;
  description: string | null;
  category: string;
}

export interface SitRep {
  generatedAt: string;
  hours: number;
  threatAnalysis: ExplainableThreatAnalysis;
  threatLevel: number;
  threatLabel: string;
  articlesCount: number;
  priorArticlesCount: number;
  eventsCount: number;
  priorEventsCount: number;
  criticalEventsCount: number;
  clusters: CorroboratedCluster[];
  events: SitRepEvent[];
  pins: SitRepPin[];
  pinsCount: number;
}

const MAX_LISTED_EVENTS = 100;
const MAX_LISTED_PINS = 50;
const MAX_LISTED_CLUSTERS = 10;
const MAX_LISTED_LOWER = 15;

const count = (sql: string, ...params: unknown[]) => (db.prepare(sql).get(...params) as { cnt: number }).cnt;

/**
 * The figures behind the report. Every count is a COUNT over the whole window:
 * the event total used to be the length of a list capped at 100, compared with
 * an uncapped previous period, so a busy day read as a decline.
 */
export function buildSitRep(hours: number): SitRep {
  const now = Date.now();
  const since = new Date(now - hours * 3_600_000).toISOString();
  const priorSince = new Date(now - hours * 2 * 3_600_000).toISOString();
  const threatAnalysis = computeExplainableThreat();

  return {
    generatedAt: new Date(now).toISOString(),
    hours,
    threatAnalysis,
    threatLevel: threatAnalysis.threatLevel,
    threatLabel: threatAnalysis.threatLabel,
    articlesCount: count("SELECT COUNT(*) AS cnt FROM articles WHERE createdAt > ?", since),
    priorArticlesCount: count("SELECT COUNT(*) AS cnt FROM articles WHERE createdAt > ? AND createdAt <= ?", priorSince, since),
    eventsCount: count("SELECT COUNT(*) AS cnt FROM events WHERE createdAt > ?", since),
    priorEventsCount: count("SELECT COUNT(*) AS cnt FROM events WHERE createdAt > ? AND createdAt <= ?", priorSince, since),
    criticalEventsCount: count(
      `SELECT COUNT(*) AS cnt FROM events WHERE createdAt > ? AND CAST(severity AS INTEGER) >= ${CRITICAL_SEVERITY}`,
      since
    ),
    clusters: clusterRecentEvents(hours),
    events: db
      .prepare(
        `SELECT id, articleId, type, title, description, severity, source, lat, lng, createdAt
         FROM events
         WHERE createdAt > ?
         ORDER BY CAST(severity AS INTEGER) DESC, createdAt DESC
         LIMIT ${MAX_LISTED_EVENTS}`
      )
      .all(since) as SitRepEvent[],
    pins: db
      .prepare(`SELECT id, lat, lng, title, description, category FROM pins ORDER BY id DESC LIMIT ${MAX_LISTED_PINS}`)
      .all() as SitRepPin[],
    pinsCount: count("SELECT COUNT(*) AS cnt FROM pins")
  };
}

const CONFIDENCE_TR = { HIGH: "yüksek", MEDIUM: "orta", LOW: "düşük", UNVERIFIED: "doğrulanmamış" } as const;
const TREND_TR = { ESCALATING: "artıyor", STABLE: "yatay", "DE-ESCALATING": "azalıyor" } as const;
const PIN_CATEGORY_TR: Record<string, string> = {
  strike: "Saldırı", movement: "Hareketlilik", nuclear: "Nükleer", naval: "Deniz", air: "Hava", info: "Bilgi"
};

const coordinates = (lat: number | null, lng: number | null) =>
  lat === null || lng === null ? "" : `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

/** Feed text inside a list item: one line, and never Markdown of its own. */
const inline = (text: string) => text.replace(/\s+/g, " ").replace(/([\\`*_[\]<>#|])/g, "\\$1").trim();

const change = (current: number, previous: number) => {
  const delta = current - previous;
  return delta === 0 ? "değişmedi" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`;
};

export function formatSitRepMarkdown(data: SitRep): string {
  const critical = data.events.filter((e) => Number(e.severity) >= CRITICAL_SEVERITY);
  const lower = data.events.filter((e) => Number(e.severity) === 3);
  const lowerTotal = Math.max(lower.length, data.eventsCount - data.criticalEventsCount);
  const corroborated = data.clusters.filter(isCorroborated);
  const { threatAnalysis: threat } = data;

  const lines: string[] = [
    "# Wartracker durum raporu",
    "",
    `**Hazırlandı:** ${formatIstanbul(data.generatedAt)} (İstanbul)  `,
    `**Kapsam:** son ${data.hours} saat  `,
    `**Tehdit seviyesi:** ${data.threatLevel}/5, ${data.threatLabel} (olay sıklığı ${TREND_TR[threat.temporalTrend]})  `,
    `**Kanıt güveni:** ${CONFIDENCE_TR[threat.confidence]}`,
    "",
    "## Seviyenin gerekçesi",
    "",
    ...threat.drivers.map((driver) => `- ${driver.description}`),
    "",
    `## Önceki ${data.hours} saate göre`,
    "",
    "| | Bu dönem | Önceki dönem | Değişim |",
    "|---|---|---|---|",
    `| Haber | ${data.articlesCount} | ${data.priorArticlesCount} | ${change(data.articlesCount, data.priorArticlesCount)} |`,
    `| Olay | ${data.eventsCount} | ${data.priorEventsCount} | ${change(data.eventsCount, data.priorEventsCount)} |`,
    "",
    `Kritik olay (şiddet 4 ve üzeri): ${data.criticalEventsCount}. Birden fazla bağımsız kaynakta geçen olay: ${corroborated.length}.`,
    "",
    "## Birden fazla kaynağın bildirdiği olaylar",
    ""
  ];

  if (corroborated.length === 0) lines.push("Bu dönemde iki ya da daha fazla bağımsız kaynakta geçen olay yok.", "");
  for (const cluster of corroborated.slice(0, MAX_LISTED_CLUSTERS)) {
    lines.push(
      `### ${inline(cluster.primaryEvent.title)}`,
      "",
      `- ${cluster.independentSourceCount} bağımsız kaynak: ${cluster.sources.join(", ")}`,
      `- İlk haber ${formatIstanbul(cluster.firstReportedAt)}, son haber ${formatIstanbul(cluster.lastReportedAt)}`
    );
    if (cluster.conflictingReports) lines.push("- Metinlerde doğrulanmamış iddia ifadesi var; kaynaklar çelişebilir");
    const where = coordinates(cluster.primaryEvent.lat, cluster.primaryEvent.lng);
    if (where) lines.push(`- Konum: ${where}`);
    lines.push("");
  }
  if (corroborated.length > MAX_LISTED_CLUSTERS) lines.push(`Listelenmeyen: ${corroborated.length - MAX_LISTED_CLUSTERS} olay.`, "");

  lines.push("## Kritik olaylar (şiddet 4 ve üzeri)", "");
  if (critical.length === 0) lines.push("Bu dönemde kritik olay kaydı yok.", "");
  for (const event of critical) {
    const where = coordinates(event.lat, event.lng);
    lines.push(
      `- **${inline(event.title)}** (şiddet ${event.severity}, ${event.source ?? "kaynak belirsiz"}, ${formatIstanbul(event.createdAt)}${where ? `, ${where}` : ""})`
    );
  }
  if (data.criticalEventsCount > critical.length) lines.push(`- Listelenmeyen: ${data.criticalEventsCount - critical.length} olay`);
  if (critical.length > 0) lines.push("");

  lines.push("## Diğer olaylar (şiddet 3)", "");
  if (lower.length === 0) lines.push(critical.length < MAX_LISTED_EVENTS ? "Bu dönemde kayıt yok." : "Kritik olaylar listeyi doldurdu.", "");
  for (const event of lower.slice(0, MAX_LISTED_LOWER)) {
    lines.push(`- ${inline(event.title)} (${event.source ?? "kaynak belirsiz"}, ${formatIstanbul(event.createdAt)})`);
  }
  if (lower.length > 0) {
    const hidden = lowerTotal - Math.min(lower.length, MAX_LISTED_LOWER);
    if (hidden > 0) lines.push(`- Listelenmeyen: ${hidden} olay`);
    lines.push("");
  }

  lines.push("## Elle konan işaretler", "");
  if (data.pins.length === 0) lines.push("Haritada işaret yok.");
  for (const pin of data.pins) {
    lines.push(
      `- **${inline(pin.title)}** (${PIN_CATEGORY_TR[pin.category] ?? pin.category}, ${coordinates(pin.lat, pin.lng)})${pin.description ? `: ${inline(pin.description)}` : ""}`
    );
  }
  if (data.pinsCount > data.pins.length) lines.push(`- Listelenmeyen: ${data.pinsCount - data.pins.length} işaret`);

  lines.push(
    "",
    "---",
    "",
    "Şiddet, haber metninden kuralla çıkarılır; olaylar bağımsız olarak doğrulanmamıştır. Karar için kaynağın kendisine bakın.",
    ""
  );
  return lines.join("\n");
}
