import { useCallback, useMemo } from 'react';
import { buildReports, groupPlaces, type Report } from '../lib/places';
import { useEventStore } from '../stores/useEventStore';
import { useMapStore } from '../stores/useMapStore';
import { useNow } from './useNow';

const HOUR = 3_600_000;

/**
 * Everything the strip, the map and the place list draw, from one list: the
 * three can then never disagree about what happened in the shown stretch.
 */
export function useReports() {
  const now = useNow();
  const newsPins = useMapStore((s) => s.newsPins);
  const filters = useMapStore((s) => s.legendFilters);
  const { events, windowHours, range } = useEventStore();
  const from = now - windowHours * HOUR;

  const all = useMemo(() => buildReports(newsPins, events), [newsPins, events]);
  const reports = useMemo(() => all.filter((r) => r.at >= from && (filters.length === 0 || (r.category !== null && filters.includes(r.category)))), [all, from, filters]);
  const places = useMemo(() => groupPlaces(reports), [reports]);
  const inRange = useCallback((r: Report) => !range || (r.at >= range.from && r.at <= range.to), [range]);

  return { now, from, reports, places, range, inRange };
}
