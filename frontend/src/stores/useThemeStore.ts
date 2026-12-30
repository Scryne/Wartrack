import { create } from 'zustand';

export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

/** Also read by the inline script in index.html, before the first paint. */
export const THEME_STORAGE_KEY = 'wt-theme';

const query = () => (typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null);

function resolve(choice: ThemeChoice): Theme {
  if (choice !== 'system') return choice;
  return query()?.matches ? 'dark' : 'light';
}

function readChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch {
    return 'system';
  }
}

function paint(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  // The browser chrome on a phone takes the colour of the top bar.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121a1f' : '#ffffff');
}

interface ThemeState {
  choice: ThemeChoice;
  theme: Theme;
  setChoice: (choice: ThemeChoice) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  choice: readChoice(),
  theme: resolve(readChoice()),
  setChoice: (choice) => {
    try {
      if (choice === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, choice);
    } catch {
      // Storage unavailable (private mode): the choice lasts for this page.
    }
    const theme = resolve(choice);
    paint(theme);
    set({ choice, theme });
  }
}));

/** Apply the theme and follow the system while no explicit choice is made. */
export function startTheme(): () => void {
  paint(useThemeStore.getState().theme);
  const media = query();
  const onChange = () => {
    if (useThemeStore.getState().choice === 'system') useThemeStore.getState().setChoice('system');
  };
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}
