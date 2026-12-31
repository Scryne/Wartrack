import type { Event } from '../types';
import { parseTimestamp } from './time';

export function eventsInRange(events: Event[], range: { from: number; to: number } | null): Event[] {
  if (!range) return events;
  return events.filter((event) => {
    const at = parseTimestamp(event.createdAt);
    return at >= range.from && at <= range.to;
  });
}
