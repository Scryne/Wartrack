import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { fold } from '../lib/fold';
import { matchedKeywords, matchesKeyword } from '../lib/watch';
import type { Article } from '../types';

interface WatchlistState {
  keywords: string[];
  /** False when the word is empty or already watched. */
  addKeyword: (kw: string) => boolean;
  removeKeyword: (kw: string) => void;
  matches: (text: string) => string[];
  matchArticle: (article: Pick<Article, 'title' | 'description' | 'aiSummary'>) => string[];
}

export const useWatchlistStore = create<WatchlistState>()(
  persist(
    (set, get) => ({
      keywords: [],
      addKeyword: (kw) => {
        const word = kw.trim().replace(/\s+/g, ' ');
        if (!word || get().keywords.some((k) => fold(k) === fold(word))) return false;
        set((s) => ({ keywords: [...s.keywords, word] }));
        return true;
      },
      removeKeyword: (kw) => set((s) => ({ keywords: s.keywords.filter((k) => k !== kw) })),
      matches: (text) => get().keywords.filter((k) => matchesKeyword(text, k)),
      matchArticle: (article) => matchedKeywords(article, get().keywords)
    }),
    { name: 'wt-watchlist', partialize: (s) => ({ keywords: s.keywords }) }
  )
);
