import { create } from 'zustand';
import { apiFetch, ApiKeyError } from '../lib/api';
import { describeFailure, expectOk } from '../lib/failure';

export interface Brief {
  text: string;
  model: string;
  modelName?: string;
  /** A model was asked and did not answer; the text is the count-based one. */
  modelFailed: boolean;
  generatedAt: string;
}

interface BriefState {
  brief: Brief | null;
  loading: boolean;
  error: string | null;
  /** The failure is the operator key; the panel offers the field instead of a retry. */
  needsKey: boolean;
  /** `force` skips the server's cache and costs a model call: button only. */
  fetchBrief: (force?: boolean) => Promise<void>;
}

let running: AbortController | null = null;

export const useBriefStore = create<BriefState>((set) => ({
  brief: null,
  loading: false,
  error: null,
  needsKey: false,

  fetchBrief: async (force = false) => {
    running?.abort();
    const controller = new AbortController();
    running = controller;
    set({ loading: true });
    try {
      const response = await expectOk(
        await apiFetch('/api/brief', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ force }),
          signal: controller.signal
        }, { quietAuth: true })
      );
      const json = (await response.json()) as { brief?: string; model?: string; modelName?: string; modelFailed?: boolean; generatedAt?: string };
      set({
        brief: {
          text: String(json.brief ?? ''),
          model: String(json.model ?? ''),
          modelName: json.modelName,
          modelFailed: json.modelFailed === true,
          generatedAt: json.generatedAt ?? new Date().toISOString()
        },
        error: null,
        needsKey: false
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      // The previous brief stays on screen under the notice: a failed refresh
      // is no reason to take away the text being read.
      const needsKey = error instanceof ApiKeyError;
      set({ needsKey, error: needsKey ? 'Durum özeti operatör anahtarı ister.' : describeFailure(error) });
    } finally {
      if (running === controller) {
        running = null;
        set({ loading: false });
      }
    }
  }
}));
