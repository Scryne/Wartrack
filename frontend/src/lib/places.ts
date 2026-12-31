import type { Event, NewsPin } from '../types';
import { areaOf, type AreaId } from './areas';
import { toLevel, type ThreatLevel } from './threat';
import { parseTimestamp } from './time';

export type Precision = 'place' | 'area' | 'country';

/** One report, whether it reached the page as a story, as an event, or as both. */
export interface Report {
  key: string;
  articleId: number | null;
  eventId: number | null;
  at: number;
  level: ThreatLevel;
  title: string;
  /** Turkish, written by a model; null when there is none. */
  summary: string | null;
  source: string;
  link: string | null;
  category: string | null;
  sources: number;
  lat: number | null;
  lng: number | null;
  placeName: string | null;
  precision: Precision;
}

export interface Place {
  key: string;
  name: string;
  lat: number;
  lng: number;
  precision: Precision;
  area: AreaId;
  /** Oldest first: the order in which a core is laid down. */
  reports: Report[];
  level: ThreatLevel;
}

export function pointKey(point: { lat: number; lng: number }): string {
  return `${point.lat.toFixed(3)},${point.lng.toFixed(3)}`;
}

/** The summarizer's answer for stories outside the theatre; not a summary. */
export const OFF_TOPIC_SUMMARY = 'Bölgesel çatışmayla doğrudan ilgisi yok.';

export const realSummary = (text: string | null | undefined): string | null => (text && text.trim() !== OFF_TOPIC_SUMMARY ? text : null);

/**
 * Stories and events describe the same news: an event is a story that passed
 * the severity rules. Counting both would show every strike twice.
 */
export function buildReports(pins: NewsPin[], events: Event[]): Report[] {
  const byArticle = new Map<number, Event>();
  for (const event of events) if (event.articleId != null) byArticle.set(event.articleId, event);
  const used = new Set<number>();
  const reports: Report[] = pins.map((pin) => {
    const event = byArticle.get(pin.id);
    if (event) used.add(event.id);
    return {
      key: `a${pin.id}`,
      articleId: pin.id,
      eventId: event?.id ?? null,
      at: parseTimestamp(event?.createdAt ?? pin.pubDate),
      level: toLevel(event?.severity ?? pin.severity ?? 1),
      title: pin.title || 'Başlıksız haber',
      summary: realSummary(pin.aiSummary),
      source: pin.source,
      link: pin.link,
      category: pin.category,
      sources: pin.corroborationCount ?? 1,
      lat: pin.lat,
      lng: pin.lng,
      placeName: pin.placeName ?? null,
      precision: pin.placePrecision ?? 'place'
    };
  });
  for (const event of events) {
    if (used.has(event.id)) continue;
    reports.push({
      key: `e${event.id}`,
      articleId: event.articleId ?? null,
      eventId: event.id,
      at: parseTimestamp(event.createdAt),
      level: toLevel(event.severity),
      title: event.title || 'Başlıksız haber',
      summary: null,
      source: event.source,
      link: event.link ?? null,
      category: null,
      sources: 1,
      lat: event.lat ?? null,
      lng: event.lng ?? null,
      placeName: event.placeName ?? null,
      precision: event.placePrecision ?? 'place'
    });
  }
  return reports.filter((r) => Number.isFinite(r.at)).sort((a, b) => a.at - b.at);
}

/** Busiest and gravest first. A country and its capital stay apart even when they share a point. */
export function groupPlaces(reports: Report[]): Place[] {
  const places = new Map<string, Place>();
  for (const report of reports) {
    if (report.lat === null || report.lng === null) continue;
    const point = { lat: report.lat, lng: report.lng };
    const key = report.precision === 'country' ? `${pointKey(point)},u` : pointKey(point);
    const place = places.get(key);
    if (place) {
      place.reports.push(report);
      if (report.level > place.level) place.level = report.level;
    } else {
      places.set(key, {
        key,
        ...point,
        name: report.placeName ?? `${point.lat.toFixed(1)}° K, ${point.lng.toFixed(1)}° D`,
        precision: report.precision,
        area: areaOf(point.lat, point.lng),
        reports: [report],
        level: report.level
      });
    }
  }
  return [...places.values()].sort((a, b) => b.reports.length - a.reports.length || b.level - a.level || a.name.localeCompare(b.name, 'tr'));
}

/** "İran" → "İran geneli": the report names the country and nothing closer. */
export const placeTitle = (place: Pick<Place, 'name' | 'precision'>): string => (place.precision === 'country' ? `${place.name} geneli` : place.name);

export const PRECISION_NOTE: Record<Precision, string | null> = {
  place: null,
  area: 'Haberler bölgeyi söylüyor, noktayı söylemiyor. Haritadaki yeri yaklaşıktır.',
  country: 'Haberler yalnız ülkeyi söylüyor. Yeri bilinmediği için haritada nokta olarak gösterilmez.'
};

export type Tally = Record<'news' | 'event' | 'critical' | 'grave', number>;

export function tally(reports: Report[]): Tally {
  const out: Tally = { news: 0, event: 0, critical: 0, grave: 0 };
  for (const { level } of reports) out[level >= 5 ? 'grave' : level === 4 ? 'critical' : level === 3 ? 'event' : 'news']++;
  return out;
}
