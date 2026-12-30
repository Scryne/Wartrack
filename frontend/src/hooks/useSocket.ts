import { useEffect } from 'react';
import { socket } from '../lib/socket';
import { playTacticalPulse } from '../lib/audio';
import { showToast } from '../lib/toast';
import { CRITICAL_SEVERITY, type ThreatLevel } from '../lib/threat';
import { useAuthStore } from '../stores/useAuthStore';
import { useBookmarkStore } from '../stores/useBookmarkStore';
import { useConnectionStore } from '../stores/useConnectionStore';
import { useEventStore } from '../stores/useEventStore';
import { useFeedStore } from '../stores/useFeedStore';
import { useMapStore } from '../stores/useMapStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { Article, Event as WarEvent, Pin } from '../types';

/** Everything the stream would have delivered while it was down. */
export async function resync(): Promise<number> {
  const [caughtUp] = await Promise.all([
    useFeedStore.getState().syncLatest(),
    useFeedStore.getState().fetchScanStatus(),
    useMapStore.getState().fetchPins(),
    useMapStore.getState().fetchNewsPins(),
    useEventStore.getState().fetchEvents(),
    useEventStore.getState().fetchThreat(),
    useBookmarkStore.getState().fetchBookmarks(),
    useSettingsStore.getState().hydrate()
  ]);
  return caughtUp;
}

export function useSocket(): void {
  useEffect(() => {
    const connection = useConnectionStore.getState;
    const soundOn = () => useSettingsStore.getState().threatSound;

    const onConnect = () => {
      const returning = connection().everConnected;
      connection().setConnected(true);
      if (!returning) return;
      void resync().then((count) => {
        showToast(count > 0 ? `Bağlantı geri geldi, ${count} yeni haber yakalandı.` : 'Bağlantı geri geldi, kaçan haber yok.', 'success');
      });
    };

    const onDisconnect = () => connection().setConnected(false);

    const onConnectError = (err: Error) => {
      connection().setConnected(false);
      // The server's handshake middleware rejects a missing or wrong key with
      // this message; any other failure is the server being unreachable.
      connection().setProblem(/unauthori[sz]ed/i.test(err.message) ? 'unauthorized' : 'offline');
    };

    const onInit = (payload: { threat_level: ThreatLevel }) => {
      useEventStore.getState().setThreatLevel(payload.threat_level);
      void useEventStore.getState().fetchThreat();
    };

    const onArticleNew = (article: Article) => {
      useFeedStore.getState().prependArticle(article);
      useMapStore.getState().addNewsPin(article);
    };

    const onArticleSummarized = ({ id, aiSummary }: { id: number; aiSummary: string }) => {
      useFeedStore.getState().updateArticleSummary(id, aiSummary);
      useMapStore.getState().applySummary(id, aiSummary);
      useBookmarkStore.getState().applySummary(id, aiSummary);
    };

    const onEventNew = (event: WarEvent) => {
      useEventStore.getState().addEvent(event);
      if (!soundOn()) return;
      const severity = Number(event.severity);
      if (severity > CRITICAL_SEVERITY) playTacticalPulse('critical');
      else if (severity === CRITICAL_SEVERITY) playTacticalPulse('alert');
      else if (severity >= 3) playTacticalPulse('ping');
    };

    const onEventDeleted = ({ id }: { id: number }) => useEventStore.getState().removeEvent(id);

    const onPinCreated = (pin: Pin) => useMapStore.getState().addPin(pin);
    const onPinUpdated = (pin: Pin) => useMapStore.getState().updatePinLocal(pin);
    const onPinDeleted = ({ id }: { id: number }) => useMapStore.getState().deletePinLocal(id);
    const onPinsCleared = () => useMapStore.getState().setPins([]);

    const onStatsUpdate = () => void useEventStore.getState().fetchThreat();

    const onThreatUpdate = ({ level, previous }: { level: ThreatLevel; previous?: ThreatLevel }) => {
      const before = previous ?? useEventStore.getState().threatLevel;
      useEventStore.getState().setThreatLevel(level);
      void useEventStore.getState().fetchThreat();
      if (soundOn() && level > before) playTacticalPulse(level >= 4 ? 'critical' : 'alert');
    };

    const onFeedRefreshed = (payload: { at?: string }) => {
      if (payload?.at) useFeedStore.setState({ lastScanAt: payload.at, scanKnown: true });
      // Merges; the list used to be replaced and scrolled back to the top.
      void useFeedStore.getState().syncLatest();
      void useEventStore.getState().fetchClusters();
    };

    const onSettingsUpdated = (settings: Record<string, unknown>) => useSettingsStore.getState().applyServerSettings(settings);

    // Socket.IO does not retry a connection the server's middleware refused,
    // so a new key needs its own handshake.
    let lastKey = useAuthStore.getState().apiKey;
    const unsubscribeAuth = useAuthStore.subscribe(({ apiKey }) => {
      if (apiKey === lastKey) return;
      lastKey = apiKey;
      socket.disconnect();
      socket.connect();
    });

    const handlers = {
      connect: onConnect,
      disconnect: onDisconnect,
      connect_error: onConnectError,
      init: onInit,
      'article:new': onArticleNew,
      'article:summarized': onArticleSummarized,
      'event:new': onEventNew,
      'event:deleted': onEventDeleted,
      'pin:created': onPinCreated,
      'pin:updated': onPinUpdated,
      'pin:deleted': onPinDeleted,
      'pins:cleared': onPinsCleared,
      'stats:update': onStatsUpdate,
      'threat:update': onThreatUpdate,
      'feed:refreshed': onFeedRefreshed,
      'settings:updated': onSettingsUpdated
    };
    const entries = Object.entries(handlers) as Array<[string, Parameters<typeof socket.on>[1]]>;
    for (const [name, handler] of entries) socket.on(name, handler);

    if (!socket.connected) socket.connect();

    return () => {
      unsubscribeAuth();
      for (const [name, handler] of entries) socket.off(name, handler);
    };
  }, []);
}
