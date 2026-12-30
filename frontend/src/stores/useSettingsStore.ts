import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiFetch } from '../lib/api';
import { expectOk, reportFailure } from '../lib/failure';

export const RSS_INTERVALS = [5, 10, 15, 30] as const;
export type RssInterval = (typeof RSS_INTERVALS)[number];

/** Settings tabs that another surface may open the dialog on. */
export type SettingsTab = 'general' | 'intelligence' | 'security' | 'diagnostics';

/** What the server stores; edited as a draft in the dialog. */
export interface ServerSettings {
  rssInterval: RssInterval;
  autoSummarize: boolean;
  aiModel: 'ollama' | 'gemini';
  threatSound: boolean;
}

interface SettingsState extends ServerSettings {
  open: boolean;
  /** Tab to show when the dialog opens; the key prompt opens it on "security". */
  openTab: SettingsTab;
  setOpen: (v: boolean, tab?: SettingsTab) => void;
  /** Write a change to the server, then apply it here. Throws when refused. */
  save: (change: Partial<ServerSettings>) => Promise<void>;
  /** One-tap switch in the header: applied at once, taken back if refused. */
  toggleSound: () => Promise<void>;
  /** Pull server state into the store. */
  hydrate: () => Promise<void>;
  /** Apply a settings:updated socket payload. */
  applyServerSettings: (settings: Record<string, unknown>) => void;
}

const SERVER_KEYS: Record<keyof ServerSettings, string> = {
  rssInterval: 'rss.interval',
  autoSummarize: 'ai.autoSummarize',
  aiModel: 'ai.model',
  threatSound: 'threat.sound'
};

function toBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return fallback;
  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

/** Map the server's dotted keys onto this store's shape. Unknown keys ignored. */
function mapServerSettings(settings: Record<string, unknown>, current: ServerSettings): Partial<ServerSettings> {
  const next: Partial<ServerSettings> = {};

  if ('rss.interval' in settings) {
    const parsed = Number(settings['rss.interval']);
    if ((RSS_INTERVALS as readonly number[]).includes(parsed)) next.rssInterval = parsed as RssInterval;
  }
  if ('ai.model' in settings) {
    const model = String(settings['ai.model']).toLowerCase();
    if (model === 'ollama' || model === 'gemini') next.aiModel = model;
  }
  if ('ai.autoSummarize' in settings) next.autoSummarize = toBoolean(settings['ai.autoSummarize'], current.autoSummarize);
  if ('threat.sound' in settings) next.threatSound = toBoolean(settings['threat.sound'], current.threatSound);

  return next;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      open: false,
      openTab: 'general',
      rssInterval: 5,
      autoSummarize: true,
      aiModel: 'ollama',
      threatSound: false,
      setOpen: (open, tab = 'general') => set(open ? { open, openTab: tab } : { open }),

      save: async (change) => {
        const body = Object.fromEntries(
          Object.entries(change).map(([key, value]) => [SERVER_KEYS[key as keyof ServerSettings], String(value)])
        );
        await expectOk(
          await apiFetch('/api/settings/', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        );
        set(change);
      },

      toggleSound: async () => {
        const threatSound = !get().threatSound;
        set({ threatSound });
        try {
          await get().save({ threatSound });
        } catch (error) {
          set({ threatSound: !threatSound });
          reportFailure('Ses ayarı kaydedilemedi', error);
        }
      },

      // Without this the store was a second, never-reconciled source of truth:
      // a fresh browser showed hardcoded defaults regardless of what the server
      // was actually running, and two browsers could silently disagree.
      hydrate: async () => {
        try {
          const response = await expectOk(await apiFetch('/api/settings'));
          get().applyServerSettings((await response.json()) as Record<string, unknown>);
        } catch {
          // Offline or backend down: keep the persisted local values.
        }
      },

      applyServerSettings: (settings) => {
        if (!settings || typeof settings !== 'object') return;
        set(mapServerSettings(settings, get()));
      }
    }),
    {
      name: 'wartracker-settings',
      // `open` is transient UI state. Persisting it meant closing the tab with
      // the settings modal open reopened it on the next load.
      partialize: ({ rssInterval, autoSummarize, aiModel, threatSound }) => ({ rssInterval, autoSummarize, aiModel, threatSound })
    }
  )
);
