import { create } from 'zustand';
import type { Box } from '../panels/mapPanel/placement';
import type { Article, NewsPin, Pin } from '../types';
import { WORKSPACES } from '../data/workspaces';
import { apiFetch } from '../lib/api';
import { expectOk } from '../lib/failure';
import { isInTheatre } from './useFeedStore';

export type { NewsPin } from '../types';

type Bounds = [[number, number], [number, number]];

/** Where the map should go next. A new object each time, so repeats count. */
export type MapTarget =
  | { kind: 'bounds'; bounds: Bounds }
  | { kind: 'point'; lat: number; lng: number; articleId?: number; eventId?: number; wide?: boolean };

interface MapStoreState {
  pins: Pin[];
  newsPins: NewsPin[];
  /** The markers could not be loaded; what is drawn is the last known set. */
  failed: boolean;
  editingPin: Pin | null;
  pinFormOpen: boolean;
  /** The map is waiting for a click to place a mark. */
  placing: boolean;
  draft: [number, number] | null;
  activeWorkspace: string;
  target: MapTarget;
  legendFilters: string[];
  hoveredLegendKey: string | null;
  hoveredArticleId: number | null;
  /** The place whose page is open; a key from lib/places. */
  place: string | null;
  /** A country the pointer is asking about, by its Turkish name. */
  litCountry: string | null;

  fetchPins: () => Promise<void>;
  fetchNewsPins: () => Promise<void>;
  addNewsPin: (article: Article) => void;
  applySummary: (id: number, aiSummary: string) => void;
  setPins: (pins: Pin[]) => void;
  addPin: (pin: Pin) => void;
  updatePinLocal: (pin: Pin) => void;
  deletePinLocal: (id: number) => void;
  createPin: (data: Pick<Pin, 'lat' | 'lng' | 'title' | 'description' | 'category'>) => Promise<Pin>;
  updatePin: (id: number, data: Pick<Pin, 'title' | 'description' | 'category'>) => Promise<void>;
  deletePin: (id: number) => Promise<void>;
  clearPins: () => Promise<number>;

  setPlacing: (placing: boolean) => void;
  openPinForm: (at: [number, number]) => void;
  editPin: (pin: Pin) => void;
  closePinForm: () => void;
  setActiveWorkspace: (workspaceId: string) => void;
  goTo: (target: MapTarget) => void;
  /** Boxes on screen that a flag must not cover. */
  taken: Box[];
  setTaken: (taken: Box[]) => void;
  toggleLegendFilter: (key: string) => void;
  clearLegendFilters: () => void;
  setHoveredLegendKey: (key: string | null) => void;
  setHoveredArticle: (id: number | null) => void;
  openPlace: (place: { key: string; lat: number; lng: number; precision: string } | null) => void;
  setLitCountry: (name: string | null) => void;
}

/** What GET /api/feed/map-pins returns at most: a busy week, not a busy hour. */
const MAX_NEWS_PINS = 500;

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const isPlaced = (article: Article): article is NewsPin => typeof article.lat === 'number' && typeof article.lng === 'number';

const closedForm = { pinFormOpen: false, editingPin: null, draft: null, placing: false };

export const useMapStore = create<MapStoreState>((set, get) => ({
  pins: [],
  newsPins: [],
  failed: false,
  editingPin: null,
  pinFormOpen: false,
  placing: false,
  draft: null,
  activeWorkspace: WORKSPACES[0].id,
  target: { kind: 'bounds', bounds: WORKSPACES[0].bounds },
  legendFilters: [],
  hoveredLegendKey: null,
  hoveredArticleId: null,
  place: null,
  litCountry: null,

  fetchPins: async () => {
    try {
      const response = await expectOk(await apiFetch('/api/pins'));
      set({ pins: (await response.json()) as Pin[] });
    } catch {
      set({ failed: true });
    }
  },

  fetchNewsPins: async () => {
    try {
      const response = await expectOk(await apiFetch(`/api/feed/map-pins?limit=${MAX_NEWS_PINS}`));
      set({ newsPins: ((await response.json()) as Article[]).filter(isPlaced), failed: false });
    } catch {
      // Clearing the map here read as "nothing is happening".
      set({ failed: true });
    }
  },

  addNewsPin: (article) => {
    if (!isPlaced(article) || !isInTheatre(article)) return;
    set((state) =>
      state.newsPins.some((p) => p.id === article.id)
        ? state
        : { newsPins: [article, ...state.newsPins].sort((a, b) => b.pubDate.localeCompare(a.pubDate)).slice(0, MAX_NEWS_PINS) }
    );
  },

  applySummary: (id, aiSummary) =>
    set((state) => (state.newsPins.some((p) => p.id === id) ? { newsPins: state.newsPins.map((p) => (p.id === id ? { ...p, aiSummary } : p)) } : state)),

  setPins: (pins) => set({ pins }),

  addPin: (pin) => {
    // The POST response and the pin:created socket event race.
    set((state) => (state.pins.some((existing) => existing.id === pin.id) ? state : { pins: [pin, ...state.pins] }));
  },

  updatePinLocal: (pin) =>
    set((state) => ({
      pins: state.pins.map((current) => (current.id === pin.id ? pin : current)),
      editingPin: state.editingPin?.id === pin.id ? pin : state.editingPin
    })),

  deletePinLocal: (id) =>
    set((state) => ({
      pins: state.pins.filter((pin) => pin.id !== id),
      ...(state.editingPin?.id === id ? closedForm : {})
    })),

  createPin: async (data) => {
    const response = await expectOk(await apiFetch('/api/pins', json('POST', data)));
    const pin = (await response.json()) as Pin;
    get().addPin(pin);
    return pin;
  },

  updatePin: async (id, data) => {
    const response = await expectOk(await apiFetch(`/api/pins/${id}`, json('PUT', data)));
    const body = (await response.json()) as { pin: Pin };
    get().updatePinLocal(body.pin);
  },

  deletePin: async (id) => {
    await expectOk(await apiFetch(`/api/pins/${id}`, { method: 'DELETE' }));
    get().deletePinLocal(id);
  },

  clearPins: async () => {
    const response = await expectOk(await apiFetch('/api/pins?all=1', { method: 'DELETE' }));
    const { deleted } = (await response.json()) as { deleted: number };
    set({ pins: [], ...closedForm });
    return deleted;
  },

  setPlacing: (placing) => set(placing ? { ...closedForm, placing } : { placing }),
  openPinForm: (draft) => set({ draft, pinFormOpen: true, editingPin: null, placing: true }),
  editPin: (pin) => set({ ...closedForm, pinFormOpen: true, editingPin: pin }),
  closePinForm: () => set(closedForm),

  setActiveWorkspace: (workspaceId) => {
    const ws = WORKSPACES.find((w) => w.id === workspaceId);
    if (ws) set({ activeWorkspace: workspaceId, place: null, target: { kind: 'bounds', bounds: ws.bounds } });
  },
  goTo: (target) => set({ target }),
  taken: [],
  setTaken: (taken) => set({ taken }),

  toggleLegendFilter: (key) =>
    set((state) => ({
      legendFilters: state.legendFilters.includes(key) ? state.legendFilters.filter((item) => item !== key) : [...state.legendFilters, key]
    })),
  clearLegendFilters: () => set({ legendFilters: [] }),
  setHoveredLegendKey: (hoveredLegendKey) => set({ hoveredLegendKey }),
  setHoveredArticle: (hoveredArticleId) => {
    if (get().hoveredArticleId !== hoveredArticleId) set({ hoveredArticleId });
  },
  openPlace: (place) =>
    set(place ? { place: place.key, target: { kind: 'point', lat: place.lat, lng: place.lng, wide: place.precision === 'country' } } : { place: null }),
  setLitCountry: (litCountry) => {
    if (get().litCountry !== litCountry) set({ litCountry });
  }
}));
