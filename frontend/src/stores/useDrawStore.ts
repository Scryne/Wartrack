import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ShapeTool = 'pen' | 'line' | 'circle' | 'rectangle';
export type DrawTool = ShapeTool | 'erase';

/** Colours are token names, not values, so a drawing survives a theme change. */
export type DrawColor = 'red' | 'blue' | 'green' | 'ink';

export interface DrawShape {
  id: string;
  tool: ShapeTool;
  color: DrawColor;
  points: [number, number][];
  radius?: number;
}

interface DrawState {
  active: boolean;
  tool: DrawTool;
  color: DrawColor;
  shapes: DrawShape[];
  toggle: () => void;
  setTool: (t: DrawTool) => void;
  setColor: (c: DrawColor) => void;
  addShape: (s: DrawShape) => void;
  removeShape: (id: string) => void;
  undoLast: () => void;
  /** Returns what was cleared so that the caller can offer it back. */
  clearAll: () => DrawShape[];
  restore: (shapes: DrawShape[]) => void;
}

export const useDrawStore = create<DrawState>()(
  persist(
    (set, get) => ({
      active: false,
      tool: 'pen',
      color: 'red',
      shapes: [],
      toggle: () => set((s) => ({ active: !s.active, tool: 'pen' })),
      setTool: (tool) => set({ tool }),
      setColor: (color) => set((s) => ({ color, tool: s.tool === 'erase' ? 'pen' : s.tool })),
      addShape: (shape) => set((s) => ({ shapes: [...s.shapes, shape] })),
      removeShape: (id) => set((s) => ({ shapes: s.shapes.filter((shape) => shape.id !== id) })),
      undoLast: () => set((s) => ({ shapes: s.shapes.slice(0, -1) })),
      clearAll: () => {
        const cleared = get().shapes;
        set({ shapes: [] });
        return cleared;
      },
      restore: (shapes) => set((s) => ({ shapes: [...shapes, ...s.shapes] }))
    }),
    { name: 'wt-drawings', partialize: (s) => ({ shapes: s.shapes, color: s.color }) }
  )
);
