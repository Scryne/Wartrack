import { Info, MoveRight, Plane, Radiation, Ship, Swords, type LucideIcon } from 'lucide-react';
import type { PinCategory } from '../types';

/** News desks: a story's category is its source's beat. Colour is the only cue on the map. */
export const NEWS_CATEGORIES = [
  { key: 'haber', label: 'Haber', color: 'var(--cat-haber)' },
  { key: 'bölge', label: 'Bölge', color: 'var(--cat-bolge)' },
  { key: 'savunma', label: 'Savunma', color: 'var(--cat-savunma)' },
  { key: 'analiz', label: 'Analiz', color: 'var(--cat-analiz)' }
] as const;

export function newsCategory(key: string): { label: string; color: string } {
  return NEWS_CATEGORIES.find((c) => c.key === key) ?? { label: key, color: 'var(--cat-haber)' };
}

/** The operator's own marks: told apart by symbol, not by six more colours. */
export const PIN_CATEGORIES: Array<{ key: PinCategory; label: string; Icon: LucideIcon }> = [
  { key: 'strike', label: 'Taarruz', Icon: Swords },
  { key: 'movement', label: 'Hareket', Icon: MoveRight },
  { key: 'nuclear', label: 'Nükleer', Icon: Radiation },
  { key: 'naval', label: 'Deniz', Icon: Ship },
  { key: 'air', label: 'Hava', Icon: Plane },
  { key: 'info', label: 'Bilgi', Icon: Info }
];

export function pinCategory(key: string) {
  return PIN_CATEGORIES.find((c) => c.key === key) ?? PIN_CATEGORIES[PIN_CATEGORIES.length - 1];
}

/** The same Lucide symbols as markup, for Leaflet icons (React cannot render there). */
const SYMBOL_PATHS: Record<PinCategory, string> = {
  strike:
    '<path d="m13 19 6-6"/><path d="M14.5 17.5 3.586 6.586A2 2 0 013 5.172V3h2.172a2 2 0 011.414.586L17.5 14.5"/><path d="m14.828 6.172 2.586-2.586A2 2 0 0118.828 3H21v2.172a2 2 0 01-.586 1.414l-2.586 2.586"/><path d="m16 16 4 4"/><path d="m5 14 4 4"/><path d="M7.5 16.5 4 20"/>',
  movement: '<path d="M18 8L22 12L18 16"/><path d="M2 12H22"/>',
  nuclear:
    '<path d="M12 12h.01"/><path d="M14 15.4641a4 4 0 0 1-4 0L7.52786 19.74597 A 1 1 0 0 0 7.99303 21.16211 10 10 0 0 0 16.00697 21.16211 1 1 0 0 0 16.47214 19.74597z"/><path d="M16 12a4 4 0 0 0-2-3.464l2.472-4.282a1 1 0 0 1 1.46-.305 10 10 0 0 1 4.006 6.94A1 1 0 0 1 21 12z"/><path d="M8 12a4 4 0 0 1 2-3.464L7.528 4.254a1 1 0 0 0-1.46-.305 10 10 0 0 0-4.006 6.94A1 1 0 0 0 3 12z"/>',
  naval:
    '<path d="M12 2v2"/><path d="M12 9.189V13"/><path d="M19 12V6a2 2 0 00-2-2H7a2 2 0 00-2 2v6"/><path d="M19.38 19A11.6 11.6 0 0021 13l-8.188-3.639a2 2 0 00-1.624 0L3 13.001a11.6 11.6 0 002.81 7.76"/><path d="M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  air: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  info: '<path d="M12 16v-5"/><path d="M12 7h.01"/>'
};

export function pinSymbol(key: string): string {
  const paths = SYMBOL_PATHS[key as PinCategory] ?? SYMBOL_PATHS.info;
  return `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}
