import { create } from 'zustand';
import type { Event } from '../types';
import { apiFetch } from '../lib/api';
import { expectOk } from '../lib/failure';
import { EVENT_SEVERITY, type ThreatLevel } from '../lib/threat';

export type { ThreatLevel } from '../lib/threat';

/** Mirrors backend ExplainableThreatAnalysis (services/threat.service.ts). */
export interface ThreatAnalysis {
  threatLevel: ThreatLevel;
  threatLabel: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  drivers: { factor: string; weight: number; description: string }[];
  metrics: {
    criticalEventsLast1h: number;
    criticalEventsLast24h: number;
    totalEventsLast24h: number;
    recent6hCount: number;
    prior6hCount: number;
    activeHotspotsCount: number;
    corroboratedClustersCount: number;
  };
  temporalTrend: 'ESCALATING' | 'STABLE' | 'DE-ESCALATING';
  calculatedAt: string;
}

/** A half answer must read as "no analysis", not take the situation card down with it. */
function isThreatAnalysis(value: unknown): value is ThreatAnalysis {
  const t = value as Partial<ThreatAnalysis> | null;
  return (
    typeof t === 'object' && t !== null &&
    [1, 2, 3, 4, 5].includes(t.threatLevel as number) &&
    Array.isArray(t.drivers) &&
    typeof t.metrics === 'object' && t.metrics !== null &&
    typeof t.temporalTrend === 'string'
  );
}

/** What several independent sources say about one event. */
export interface Corroboration {
  sources: string[];
  independentSourceCount: number;
  conflictingReports: boolean;
}

interface Cluster extends Corroboration {
  eventIds: number[];
}

export const EVENT_WINDOWS = [24, 48, 168] as const;
export type EventWindow = (typeof EVENT_WINDOWS)[number];

export interface TimeRange {
  from: number;
  to: number;
}

interface EventStoreState {
  events: Event[];
  /** The server holds more events in the window than were loaded. */
  truncated: boolean;
  windowHours: EventWindow;
  /** A stretch of the strip the operator marked; narrows the list and the map. */
  range: TimeRange | null;
  corroboration: Map<number, Corroboration>;
  unread: Set<number>;
  unreadCount: number;
  selectedId: number | null;
  threatLevel: ThreatLevel;
  /**
   * The server's explainable analysis is the only source of the threat level.
   * The client used to derive its own level from whatever events happened to
   * be loaded, which was none until the events tab was opened: the header
   * read 5 while the panel under it counted 0 critical events.
   */
  threat: ThreatAnalysis | null;
  /** Nothing has come back yet and the last try failed: the level is unknown, not calm. */
  threatFailed: boolean;
  loading: boolean;
  loaded: boolean;
  failed: boolean;

  fetchEvents: () => Promise<void>;
  fetchClusters: () => Promise<void>;
  fetchThreat: () => Promise<void>;
  setWindow: (hours: EventWindow) => void;
  setRange: (range: TimeRange | null) => void;
  select: (id: number | null) => void;
  addEvent: (event: Event) => void;
  removeEvent: (id: number) => void;
  markAllRead: () => void;
  setThreatLevel: (level: ThreatLevel) => void;
}

const PAGE = 200;
const MAX_PAGES = 5;

/** Coalesces bursts of live events into one re-analysis. */
const REFRESH_DEBOUNCE_MS = 1_500;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let eventsRequest = 0;

const byTime = (a: Event, b: Event) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id;

export const useEventStore = create<EventStoreState>((set, get) => ({
  events: [],
  truncated: false,
  windowHours: 48,
  range: null,
  corroboration: new Map(),
  unread: new Set<number>(),
  unreadCount: 0,
  selectedId: null,
  threatLevel: 1,
  threat: null,
  threatFailed: false,
  loading: false,
  loaded: false,
  failed: false,

  fetchEvents: async () => {
    const request = ++eventsRequest;
    set({ loading: true });
    try {
      const events: Event[] = [];
      let total = 0;
      for (let page = 0; page < MAX_PAGES; page++) {
        const params = new URLSearchParams({
          hours: String(get().windowHours),
          minSeverity: String(EVENT_SEVERITY),
          limit: String(PAGE),
          offset: String(page * PAGE)
        });
        const response = await expectOk(await apiFetch(`/api/events?${params}`));
        const json = (await response.json()) as { data?: Event[]; total?: number };
        const rows = json.data ?? [];
        events.push(...rows);
        total = json.total ?? events.length;
        if (rows.length < PAGE || events.length >= total) break;
      }
      if (request !== eventsRequest) return;
      const unique = [...new Map(events.map((e) => [e.id, e])).values()].sort(byTime);
      set({ events: unique, truncated: total > unique.length, loading: false, loaded: true, failed: false });
      void get().fetchClusters();
    } catch {
      if (request === eventsRequest) set({ loading: false, failed: true });
    }
  },

  fetchClusters: async () => {
    try {
      const response = await expectOk(await apiFetch(`/api/events/clusters?hours=${get().windowHours}`));
      const json = (await response.json()) as { clusters?: Cluster[] };
      const corroboration = new Map<number, Corroboration>();
      for (const cluster of json.clusters ?? []) {
        for (const id of cluster.eventIds) corroboration.set(id, cluster);
      }
      set({ corroboration });
    } catch {
      // Supplementary: rows simply carry no "confirmed by" note until the next pass.
    }
  },

  fetchThreat: async () => {
    try {
      const response = await expectOk(await apiFetch('/api/events/threat-analysis'));
      const threat: unknown = await response.json();
      if (!isThreatAnalysis(threat)) throw new Error('Malformed threat analysis');
      set({ threat, threatLevel: threat.threatLevel, threatFailed: false });
    } catch {
      set({ threatFailed: true });
      // Keep the last known analysis; the panel shows its timestamp, so a
      // stale reading is visible rather than silently replaced by a guess.
    }
  },

  setWindow: (windowHours) => {
    set({ windowHours, range: null });
    void get().fetchEvents();
  },

  setRange: (range) => set({ range }),

  select: (selectedId) => {
    if (selectedId === null || !get().unread.has(selectedId)) {
      set({ selectedId });
      return;
    }
    const unread = new Set(get().unread);
    unread.delete(selectedId);
    set({ selectedId, unread, unreadCount: unread.size });
  },

  addEvent: (event) => {
    if (Number(event.severity) < EVENT_SEVERITY) return;
    if (get().events.some((e) => e.id === event.id)) return;
    set((state) => {
      const unread = new Set(state.unread).add(event.id);
      return { events: [event, ...state.events].sort(byTime), unread, unreadCount: unread.size };
    });
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      void get().fetchThreat();
    }, REFRESH_DEBOUNCE_MS);
  },

  removeEvent: (id) =>
    set((state) => {
      const unread = new Set(state.unread);
      unread.delete(id);
      return {
        events: state.events.filter((e) => e.id !== id),
        unread,
        unreadCount: unread.size,
        selectedId: state.selectedId === id ? null : state.selectedId
      };
    }),

  markAllRead: () => set({ unread: new Set(), unreadCount: 0 }),

  setThreatLevel: (threatLevel) => set({ threatLevel })
}));

/** 1 is also the value before anything arrives; only an analysis or a level pushed by the server counts as known. */
export const isLevelKnown = (s: Pick<EventStoreState, 'threat' | 'threatLevel'>): boolean => s.threat !== null || s.threatLevel > 1;
