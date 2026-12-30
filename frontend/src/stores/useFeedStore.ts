import { create } from 'zustand';
import type { Article } from '../types';
import { useWatchlistStore } from './useWatchlistStore';
import { apiFetch } from '../lib/api';
import { describeFailure, expectOk, reportFailure } from '../lib/failure';
import { fold } from '../lib/fold';
import { showToast } from '../lib/toast';

const PAGE_SIZE = 50;

export type FeedTab = 'all' | 'haber' | 'bölge' | 'savunma' | 'analiz' | 'bookmarks';

export interface SourceHealth {
  name: string;
  category: string;
  articleCount: number;
  lastArticle: string | null;
  health: 'healthy' | 'degraded' | 'open';
  failCount: number;
  lastError: string | null;
}

interface FeedStoreState {
  articles: Article[];
  /** Arrived while the operator was reading further down; shown on request. */
  incoming: Article[];
  /** The list is scrolled to its top, so a new story may take the first row. */
  atTop: boolean;
  loading: boolean;
  error: string | null;
  activeTab: FeedTab;
  searchQuery: string;
  selectedSource: string | null;
  page: number;
  total: number;
  hasMore: boolean;
  refreshing: boolean;
  /** Only stories about the conflict and placed in the region. */
  theatreOnly: boolean;
  /** When the server last finished reading every source. */
  lastScanAt: string | null;
  scanKnown: boolean;
  sources: SourceHealth[];
  sourcesFailed: boolean;

  fetchArticles: () => Promise<void>;
  /** Merge the newest page in without moving what is on screen. */
  syncLatest: () => Promise<number>;
  loadMore: () => Promise<void>;
  setTab: (tab: FeedTab) => void;
  setSearch: (query: string) => void;
  setSource: (source: string | null) => void;
  setTheatreOnly: (value: boolean) => void;
  setAtTop: (value: boolean) => void;
  showIncoming: () => void;
  refresh: () => Promise<void>;
  fetchScanStatus: () => Promise<void>;
  fetchSources: () => Promise<void>;
  prependArticle: (article: Article) => void;
  updateArticleSummary: (id: number, aiSummary: string) => void;
  filteredArticles: () => Article[];
}

type Filters = Pick<FeedStoreState, 'activeTab' | 'searchQuery' | 'selectedSource' | 'theatreOnly'>;

function feedParams(state: Filters, offset: number): URLSearchParams {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (state.activeTab !== 'all' && state.activeTab !== 'bookmarks') params.set('category', state.activeTab);
  if (state.searchQuery) params.set('search', state.searchQuery);
  if (state.selectedSource) params.set('source', state.selectedSource);
  if (state.theatreOnly) params.set('scope', 'theatre');
  return params;
}

export function isInTheatre(article: Article): boolean {
  return article.inTheatre ?? (article.lat != null && article.lng != null);
}

/** The filters the server applies to a page, for stories pushed past it. */
export function passesFilters(article: Article, state: Filters): boolean {
  if (state.activeTab !== 'all' && state.activeTab !== 'bookmarks' && article.category !== state.activeTab) return false;
  if (state.theatreOnly && !isInTheatre(article)) return false;
  if (state.selectedSource && article.source !== state.selectedSource) return false;
  const query = fold(state.searchQuery.trim());
  return !query || [article.title, article.description, article.aiSummary, article.source].some((text) => text && fold(text).includes(query));
}

const newestFirst = (a: Article, b: Article) => (b.pubDate ?? '').localeCompare(a.pubDate ?? '') || b.id - a.id;

/** Answers from a tab or query already left behind are dropped. */
let listRequest = 0;

async function readPage(state: Filters, offset: number): Promise<{ data: Article[]; total: number }> {
  const response = await expectOk(await apiFetch(`/api/feed?${feedParams(state, offset)}`));
  const json = (await response.json()) as { data?: Article[]; total?: number };
  return { data: json.data ?? [], total: json.total ?? 0 };
}

export const useFeedStore = create<FeedStoreState>((set, get) => {
  const reload = (change: Partial<Filters>) => {
    set({ ...change, articles: [], incoming: [], page: 0, hasMore: true });
    if (get().activeTab !== 'bookmarks') void get().fetchArticles();
  };

  /** Rows the list does not hold yet: on screen at the top, queued otherwise. */
  const admit = (fresh: Article[]) =>
    set((state) => {
      const seen = new Set([...state.articles, ...state.incoming].flatMap((a) => [a.id, a.guid]));
      const added = fresh.filter((a) => !seen.has(a.id) && !seen.has(a.guid));
      if (added.length === 0) return state;
      const total = state.total + added.length;
      if (state.atTop) return { articles: [...added, ...state.articles].sort(newestFirst), total };
      return { incoming: [...added, ...state.incoming].sort(newestFirst), total };
    });

  return {
    articles: [],
    incoming: [],
    atTop: true,
    loading: false,
    error: null,
    activeTab: 'all',
    searchQuery: '',
    selectedSource: null,
    page: 0,
    total: 0,
    hasMore: true,
    refreshing: false,
    theatreOnly: true,
    lastScanAt: null,
    scanKnown: false,
    sources: [],
    sourcesFailed: false,

    fetchArticles: async () => {
      const request = ++listRequest;
      set({ loading: true, error: null, page: 0 });
      try {
        const { data, total } = await readPage(get(), 0);
        if (request !== listRequest) return;
        set({ articles: data, incoming: [], total, hasMore: data.length >= PAGE_SIZE, loading: false });
      } catch (error) {
        if (request === listRequest) set({ error: describeFailure(error), loading: false });
      }
    },

    syncLatest: async () => {
      const request = listRequest;
      try {
        const { data, total } = await readPage(get(), 0);
        if (request !== listRequest) return 0;
        const known = new Set([...get().articles, ...get().incoming].map((a) => a.id));
        const fresh = data.filter((a) => !known.has(a.id));
        if (fresh.length >= PAGE_SIZE && known.size > 0 && get().atTop) {
          // A whole page of news: there is a gap below it, so start over.
          await get().fetchArticles();
          return fresh.length;
        }
        admit(fresh);
        set({ total, error: null });
        return fresh.length;
      } catch {
        return 0; // The list on screen is still the last good one.
      }
    },

    loadMore: async () => {
      const { page, loading, hasMore } = get();
      if (loading || !hasMore) return;

      const request = listRequest;
      const nextPage = page + 1;
      set({ loading: true });

      try {
        const { data, total } = await readPage(get(), nextPage * PAGE_SIZE);
        if (request !== listRequest) return;
        set((state) => {
          // Realtime prepends shift the server-side offset window, so a page can
          // legitimately contain rows already on screen.
          const seen = new Set(state.articles.map((a) => a.id));
          return {
            articles: [...state.articles, ...data.filter((a) => !seen.has(a.id))],
            page: nextPage,
            total,
            // Based on the server page size, not the deduped length: a full page
            // that happened to be entirely duplicates still means more remain.
            hasMore: data.length >= PAGE_SIZE,
            error: null,
            loading: false
          };
        });
      } catch (error) {
        if (request === listRequest) set({ error: describeFailure(error), loading: false });
      }
    },

    setTab: (activeTab) => {
      if (activeTab !== get().activeTab) reload({ activeTab });
    },
    setSearch: (searchQuery) => {
      if (searchQuery !== get().searchQuery) reload({ searchQuery });
    },
    setSource: (selectedSource) => reload({ selectedSource }),
    setTheatreOnly: (theatreOnly) => reload({ theatreOnly }),

    setAtTop: (atTop) => {
      if (atTop !== get().atTop) set({ atTop });
    },

    showIncoming: () => set((state) => ({ articles: [...state.incoming, ...state.articles].sort(newestFirst), incoming: [], atTop: true })),

    refresh: async () => {
      if (get().refreshing) return;
      set({ refreshing: true });
      try {
        const response = await expectOk(await apiFetch('/api/feed/refresh', { method: 'POST' }));
        const result = (await response.json()) as { sourcesScanned: number; newArticles: number; newEvents: number; failedSources?: string[] };
        const failed = result.failedSources ?? [];
        const found = result.newArticles > 0 ? `${result.newArticles} yeni haber, ${result.newEvents} yeni olay` : 'yeni haber yok';
        showToast(
          failed.length > 0
            ? `${result.sourcesScanned} kaynak tarandı: ${found}. Yanıt vermeyen: ${failed.join(', ')}.`
            : `${result.sourcesScanned} kaynak tarandı: ${found}.`,
          failed.length > 0 ? 'info' : 'success'
        );
        await Promise.all([get().syncLatest(), get().fetchScanStatus(), get().fetchSources()]);
      } catch (error) {
        reportFailure('Kaynaklar taranamadı', error);
      } finally {
        set({ refreshing: false });
      }
    },

    fetchScanStatus: async () => {
      try {
        const response = await expectOk(await apiFetch('/api/feed/health'));
        const json = (await response.json()) as { ingest?: { lastCompletedAt?: string | null } };
        set({ lastScanAt: json.ingest?.lastCompletedAt ?? null, scanKnown: true });
      } catch {
        // Unknown stays unknown; the header then says nothing about freshness.
      }
    },

    fetchSources: async () => {
      try {
        const response = await expectOk(await apiFetch('/api/feed/sources'));
        set({ sources: (await response.json()) as SourceHealth[], sourcesFailed: false });
      } catch {
        set({ sourcesFailed: true });
      }
    },

    prependArticle: (article) => {
      if (get().activeTab === 'bookmarks' || !passesFilters(article, get())) return;
      admit([article]);
    },

    updateArticleSummary: (id, aiSummary) => {
      const apply = (list: Article[]) => list.map((a) => (a.id === id ? { ...a, aiSummary } : a));
      set((state) => ({ articles: apply(state.articles), incoming: apply(state.incoming) }));
    },

    filteredArticles: () => {
      const { matchArticle } = useWatchlistStore.getState();
      const watched: Article[] = [];
      const rest: Article[] = [];
      for (const article of get().articles) (matchArticle(article).length > 0 ? watched : rest).push(article);
      return [...watched, ...rest];
    }
  };
});
