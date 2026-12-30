import { create } from 'zustand';

/**
 * Why the live stream is down matters to the operator: a missing or wrong key
 * is fixed in Settings, a dead server is not. Both used to read "BAĞLANTI YOK".
 */
export type ConnectionProblem = 'none' | 'offline' | 'unauthorized';

interface State {
  connected: boolean;
  problem: ConnectionProblem;
  /** The stream has been up at least once since the page opened. */
  everConnected: boolean;
  /** When it last went down; null while up or before the first connection. */
  lostAt: number | null;
  setConnected: (v: boolean) => void;
  setProblem: (p: ConnectionProblem) => void;
}

export const useConnectionStore = create<State>((set) => ({
  connected: false,
  problem: 'none',
  everConnected: false,
  lostAt: null,
  setConnected: (connected) =>
    set((state) =>
      connected
        ? { connected, problem: 'none', everConnected: true, lostAt: null }
        : { connected, lostAt: state.connected ? Date.now() : state.lostAt }
    ),
  setProblem: (problem) => set({ problem })
}));
