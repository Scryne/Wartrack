import type { ThreatAnalysis } from '../stores/useEventStore';
import type { Event } from '../types';
import { busiestArea } from './areas';

const number = new Intl.NumberFormat('tr-TR');

/**
 * The situation in one sentence, from the same figures the level is computed
 * from: how much, since when, where.
 */
export function situationHeadline(threat: ThreatAnalysis | null, events: Event[], now: number): string {
  if (!threat) return 'Durum hesaplanıyor';
  const { criticalEventsLast1h: hour, criticalEventsLast24h: day, totalEventsLast24h: all } = threat.metrics;

  if (day === 0) {
    return all > 0 ? `Son 24 saatte kritik olay yok, ${number.format(all)} düşük şiddetli olay var` : 'Son 24 saatte bölgede olay yok';
  }

  const top = busiestArea(events, now);
  let where = '';
  if (top && top.total > 1) {
    where = top.count === top.total ? `, hepsi ${top.area.locative}` : top.count * 2 > top.total ? `, çoğu ${top.area.locative}` : `, en çok ${top.area.locative}`;
  } else if (top) {
    where = ` ${top.area.locative}`;
  }
  const lead = `Son 24 saatte ${number.format(day)} kritik olay${where}`;
  return hour > 0 ? `${lead}; ${number.format(hour)} tanesi son bir saatte` : lead;
}
