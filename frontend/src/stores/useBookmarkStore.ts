import { create } from 'zustand';
import type { Article } from '../types';
import { apiFetch } from '../lib/api';
import { expectOk, reportFailure } from '../lib/failure';

interface BookmarkState {
  ids: Set<number>;
  articles: Article[];
  loaded: boolean;
  /** The list could not be read; what is shown is the last known one. */
  failed: boolean;
  /** Resolves false when the server refused; the operator has been told. */
  toggle: (article: Article) => Promise<boolean>;
  isBookmarked: (id: number) => boolean;
  fetchBookmarks: () => Promise<void>;
  applySummary: (id: number, aiSummary: string) => void;
}

const withArticles = (articles: Article[]) => ({ articles, ids: new Set(articles.map((a) => a.id)) });

export const useBookmarkStore = create<BookmarkState>((set, get) => ({
  ids: new Set<number>(),
  articles: [],
  loaded: false,
  failed: false,

  isBookmarked: (id) => get().ids.has(id),

  fetchBookmarks: async () => {
    try {
      const response = await expectOk(await apiFetch('/api/bookmarks'));
      set({ ...withArticles((await response.json()) as Article[]), loaded: true, failed: false });
    } catch {
      // Emptying the list here told the operator their saved stories were gone.
      set({ failed: true });
    }
  },

  toggle: async (article) => {
    const before = get().articles;
    const saved = get().ids.has(article.id);
    set(withArticles(saved ? before.filter((a) => a.id !== article.id) : [article, ...before]));

    try {
      await expectOk(
        saved
          ? await apiFetch(`/api/bookmarks/${article.id}`, { method: 'DELETE' })
          : await apiFetch('/api/bookmarks', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ articleId: article.id })
            })
      );
      return true;
    } catch (error) {
      set((state) =>
        withArticles(saved ? [article, ...state.articles.filter((a) => a.id !== article.id)] : state.articles.filter((a) => a.id !== article.id))
      );
      reportFailure(saved ? 'Haber kaydedilenlerden çıkarılamadı' : 'Haber kaydedilemedi', error);
      return false;
    }
  },

  applySummary: (id, aiSummary) => {
    if (!get().ids.has(id)) return;
    set((state) => ({ articles: state.articles.map((a) => (a.id === id ? { ...a, aiSummary } : a)) }));
  }
}));
