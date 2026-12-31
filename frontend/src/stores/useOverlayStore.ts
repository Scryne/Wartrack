import { create } from 'zustand';

/** What a phone shows; wider screens show everything at once. */
export type MobileView = 'map' | 'feed' | 'events' | 'places' | 'media';
export type DeskTab = 'feed' | 'events' | 'places';

const MEDIA_KEY = 'wt-media-collapsed';

function readMedia(): boolean {
  try {
    return localStorage.getItem(MEDIA_KEY) === '0';
  } catch {
    return false;
  }
}

interface OverlayState {
  commandPaletteOpen: boolean;
  briefOpen: boolean;
  deskTab: DeskTab;
  mobileView: MobileView;
  /** The broadcast window on a wide screen; closed until asked for. */
  mediaOpen: boolean;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  toggleCommandPalette: () => void;
  setBriefOpen: (open: boolean) => void;
  setDeskTab: (tab: DeskTab) => void;
  setMobileView: (view: MobileView) => void;
  setMediaOpen: (open: boolean) => void;
}

export const useOverlayStore = create<OverlayState>((set) => ({
  commandPaletteOpen: false,
  briefOpen: false,
  deskTab: 'feed',
  mobileView: 'map',
  mediaOpen: readMedia(),
  openCommandPalette: () => set({ commandPaletteOpen: true }),
  closeCommandPalette: () => set({ commandPaletteOpen: false }),
  toggleCommandPalette: () => set((state) => ({ commandPaletteOpen: !state.commandPaletteOpen })),
  setBriefOpen: (briefOpen) => set({ briefOpen }),
  setMediaOpen: (mediaOpen) => {
    set({ mediaOpen });
    try {
      localStorage.setItem(MEDIA_KEY, mediaOpen ? '0' : '1');
    } catch {
      // Storage unavailable (private mode): the choice lasts for this page.
    }
  },
  setDeskTab: (deskTab) => set({ deskTab, mobileView: deskTab, briefOpen: false }),
  setMobileView: (mobileView) =>
    set(mobileView === 'feed' || mobileView === 'events' || mobileView === 'places' ? { mobileView, deskTab: mobileView, briefOpen: false } : { mobileView, briefOpen: false })
}));
