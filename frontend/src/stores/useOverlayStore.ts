import { create } from 'zustand';

/** What a phone shows; wider screens show everything at once. */
export type MobileView = 'map' | 'feed' | 'events' | 'media';
export type DeskTab = 'feed' | 'events';

interface OverlayState {
  commandPaletteOpen: boolean;
  briefOpen: boolean;
  deskTab: DeskTab;
  mobileView: MobileView;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  toggleCommandPalette: () => void;
  setBriefOpen: (open: boolean) => void;
  setDeskTab: (tab: DeskTab) => void;
  setMobileView: (view: MobileView) => void;
}

export const useOverlayStore = create<OverlayState>((set) => ({
  commandPaletteOpen: false,
  briefOpen: false,
  deskTab: 'feed',
  mobileView: 'map',
  openCommandPalette: () => set({ commandPaletteOpen: true }),
  closeCommandPalette: () => set({ commandPaletteOpen: false }),
  toggleCommandPalette: () => set((state) => ({ commandPaletteOpen: !state.commandPaletteOpen })),
  // The brief slides over the map, so a phone has to be looking at the map.
  setBriefOpen: (briefOpen) => set(briefOpen ? { briefOpen, mobileView: 'map' } : { briefOpen }),
  setDeskTab: (deskTab) => set({ deskTab, mobileView: deskTab }),
  setMobileView: (mobileView) =>
    set(mobileView === 'feed' || mobileView === 'events' ? { mobileView, deskTab: mobileView, briefOpen: false } : { mobileView, briefOpen: false })
}));
