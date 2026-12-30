import { create } from 'zustand';

export interface ConfirmRequest {
  title: string;
  body: string;
  confirmLabel: string;
}

interface ConfirmState {
  request: ConfirmRequest | null;
  settle: (confirmed: boolean) => void;
}

let resolver: ((confirmed: boolean) => void) | null = null;

export const useConfirmStore = create<ConfirmState>((set) => ({
  request: null,
  settle: (confirmed) => {
    set({ request: null });
    resolver?.(confirmed);
    resolver = null;
  }
}));

/** Ask before a destructive action. A second question answers the first "no". */
export function confirmAction(request: ConfirmRequest): Promise<boolean> {
  resolver?.(false);
  return new Promise((resolve) => {
    resolver = resolve;
    useConfirmStore.setState({ request });
  });
}
