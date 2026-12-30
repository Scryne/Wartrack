import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type MapLayer = 'nuclear' | 'sam' | 'heatmap';

interface LayerState extends Record<MapLayer, boolean> {
  toggle: (layer: MapLayer) => void;
}

export const useLayerStore = create<LayerState>()(
  persist(
    (set) => ({
      nuclear: false,
      sam: false,
      heatmap: false,
      toggle: (layer) => set((s) => ({ [layer]: !s[layer] }))
    }),
    { name: 'wt-layers', partialize: ({ nuclear, sam, heatmap }) => ({ nuclear, sam, heatmap }) }
  )
);
