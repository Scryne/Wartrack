import { parseTimestamp } from './time';
import { CRITICAL_SEVERITY } from './threat';
import type { Event } from '../types';

/**
 * The four stretches of map the event strip is drawn in. They answer "where"
 * in one word; the theatres in data/workspaces.ts are camera framings and
 * overlap, so they cannot.
 */
export type AreaId = 'levant' | 'irak-iran' | 'korfez' | 'kizildeniz' | 'diger';

export interface Area {
  id: AreaId;
  name: string;
  /** "… olay, çoğu {locative}". */
  locative: string;
  bounds: [[number, number], [number, number]] | null;
}

export const AREAS: Area[] = [
  { id: 'levant', name: 'Levant', locative: 'Levant’ta', bounds: [[29.2, 32.5], [37.4, 42.2]] },
  { id: 'irak-iran', name: 'Irak ve İran', locative: 'Irak ve İran’da', bounds: [[29.5, 39.0], [38.5, 61.0]] },
  { id: 'korfez', name: 'Körfez', locative: 'Körfez’de', bounds: [[21.5, 45.5], [30.8, 60.0]] },
  { id: 'kizildeniz', name: 'Kızıldeniz', locative: 'Kızıldeniz ve Yemen’de', bounds: [[11.5, 34.0], [28.5, 54.0]] },
  { id: 'diger', name: 'Diğer', locative: 'bölge çevresinde', bounds: null }
];

export function areaOf(lat: number | null | undefined, lng: number | null | undefined): AreaId {
  if (typeof lat !== 'number' || typeof lng !== 'number') return 'diger';
  // Sinai and southern Israel share latitudes with the northern Red Sea.
  if (lat >= 29.2 && lat <= 37.4 && lng >= 32.5 && lng < 40) return 'levant';
  if (lat > 37.4 && lng < 42.2) return 'diger';
  // The Gulf coast: Kuwait, Bahrain, Qatar, the Emirates, Oman, Hormuz.
  if (lat >= 22 && lat <= 30 && lng >= 46.5 && lng <= 60 && !(lat > 28.5 && lng > 51.5)) return 'korfez';
  if (lat >= 28.5 && lat <= 40 && lng >= 38 && lng <= 63.5) return 'irak-iran';
  if (lat >= 10.5 && lat < 29.2 && lng >= 32 && lng <= 54) return 'kizildeniz';
  return 'diger';
}

/** The area holding most of the last day's critical events, if any. */
export function busiestArea(events: Event[], now: number): { area: Area; count: number; total: number } | null {
  const counts = new Map<AreaId, number>();
  let total = 0;
  for (const event of events) {
    if (Number(event.severity) < CRITICAL_SEVERITY) continue;
    const at = parseTimestamp(event.createdAt);
    if (!Number.isFinite(at) || at < now - 86_400_000) continue;
    total++;
    const id = areaOf(event.lat, event.lng);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const [top] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (!top) return null;
  const area = AREAS.find((a) => a.id === top[0]);
  return area ? { area, count: top[1], total } : null;
}
