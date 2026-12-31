import { create } from 'zustand';

const KEY = 'wt-last-look';
/** Coming back after less than this is the same look. */
const AWAY_MS = 10 * 60_000;

function read(): number | null {
  try {
    const value = Number(localStorage.getItem(KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** When the page was last left, on this browser; null on a first visit. */
export const useLastLook = create<{ at: number | null }>(() => ({ at: read() }));

/** Remembers the moment the page is left; a long absence moves the line. */
export function startLastLook(): () => void {
  let leftAt: number | null = null;
  const onChange = () => {
    const now = Date.now();
    if (document.visibilityState === 'hidden') {
      leftAt = now;
      try {
        localStorage.setItem(KEY, String(now));
      } catch {
        // Storage unavailable (private mode): no line on the next visit.
      }
    } else if (leftAt !== null && now - leftAt > AWAY_MS) {
      useLastLook.setState({ at: leftAt });
    }
  };
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}
