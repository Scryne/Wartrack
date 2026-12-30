import { findWordStarts, fold, type TextRange } from './fold';

/**
 * Headlines arrive in English until the summary lands, so a Turkish watch word
 * has to know its English spellings. Only names an operator of this region
 * would type; anything else is matched as written.
 */
const ENGLISH: Record<string, string[]> = {
  hurmuz: ['Hormuz'],
  gazze: ['Gaza'],
  lubnan: ['Lebanon', 'Lebanese'],
  suriye: ['Syria'],
  yemen: ['Yemen'],
  irak: ['Iraq'],
  israil: ['Israel'],
  misir: ['Egypt'],
  urdun: ['Jordan'],
  kudus: ['Jerusalem'],
  tahran: ['Tehran'],
  isfahan: ['Isfahan', 'Esfahan'],
  beyrut: ['Beirut'],
  sam: ['Damascus'],
  halep: ['Aleppo'],
  bagdat: ['Baghdad'],
  refah: ['Rafah'],
  hayfa: ['Haifa'],
  'bati seria': ['West Bank'],
  kizildeniz: ['Red Sea'],
  'kizil deniz': ['Red Sea'],
  husi: ['Houthi'],
  husiler: ['Houthi'],
  hizbullah: ['Hezbollah', 'Hizbullah'],
  fuze: ['missile', 'rocket'],
  nukleer: ['nuclear'],
  iha: ['drone', 'UAV'],
  siha: ['drone', 'UAV'],
  ateskes: ['ceasefire', 'cease-fire', 'truce']
};

export function watchTerms(keyword: string): string[] {
  return [keyword, ...(ENGLISH[fold(keyword.trim())] ?? [])];
}

interface WatchableText {
  title: string;
  description?: string | null;
  aiSummary?: string | null;
}

export function matchesKeyword(text: string, keyword: string): boolean {
  return findWordStarts(text, watchTerms(keyword)).length > 0;
}

/** The watch words an article mentions, in its headline, blurb or Turkish summary. */
export function matchedKeywords(article: WatchableText, keywords: string[]): string[] {
  if (keywords.length === 0) return [];
  const text = [article.title, article.description ?? '', article.aiSummary ?? ''].join('\n');
  return keywords.filter((keyword) => matchesKeyword(text, keyword));
}

/** Articles that mention a watch word come first; order within each half is kept. */
export function watchedFirst<T extends WatchableText>(articles: T[], keywords: string[]): T[] {
  const watched: T[] = [];
  const rest: T[] = [];
  for (const article of articles) (matchedKeywords(article, keywords).length > 0 ? watched : rest).push(article);
  return [...watched, ...rest];
}

export function watchRanges(text: string, keywords: string[]): TextRange[] {
  return findWordStarts(text, keywords.flatMap(watchTerms));
}
