import { create } from 'zustand';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
  action?: ToastAction;
  /** Repeats of the same message fold into one toast. */
  count: number;
}

interface ToastState {
  toasts: Toast[];
  dismiss: (id: number) => void;
}

const MAX_TOASTS = 4;
let nextId = 0;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}));

/** Long enough to read a two-line message; errors and undo offers stay longer. */
export function toastDuration(toast: Pick<Toast, 'type' | 'action'>): number {
  return toast.type === 'error' || toast.action ? 8_000 : 4_000;
}

export function showToast(message: string, type: ToastType = 'info', action?: ToastAction): number {
  const id = ++nextId;
  useToastStore.setState((state) => {
    const same = state.toasts.find((t) => t.message === message && t.type === type && !t.action && !action);
    const rest = state.toasts.filter((t) => t !== same);
    return { toasts: [...rest, { id, message, type, action, count: (same?.count ?? 0) + 1 }].slice(-MAX_TOASTS) };
  });
  return id;
}
