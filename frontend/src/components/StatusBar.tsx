import { useEffect, useState } from 'react';
import { Command, Eye, KeyRound, Monitor, Moon, Settings, Sun, Volume2, VolumeX } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { THREAT_LABEL } from '../lib/threat';
import { formatAgo, formatFull } from '../lib/time';
import { useAuthStore } from '../stores/useAuthStore';
import { useConnectionStore } from '../stores/useConnectionStore';
import { isLevelKnown, useEventStore } from '../stores/useEventStore';
import { useFeedStore } from '../stores/useFeedStore';
import { useOverlayStore } from '../stores/useOverlayStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useThemeStore, type ThemeChoice } from '../stores/useThemeStore';
import { useWatchlistStore } from '../stores/useWatchlistStore';

const clockFormat = new Intl.DateTimeFormat('tr-TR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  timeZone: 'Europe/Istanbul'
});

/** Its own component so that the bar does not re-render every second. */
function Clock() {
  const [time, setTime] = useState(() => clockFormat.format(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setTime(clockFormat.format(new Date())), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time className="bar-clock" title="İstanbul saati">
      {time}
    </time>
  );
}

const THEMES: Record<ThemeChoice, { label: string; next: ThemeChoice; Icon: typeof Sun }> = {
  system: { label: 'Sistem teması', next: 'light', Icon: Monitor },
  light: { label: 'Açık tema', next: 'dark', Icon: Sun },
  dark: { label: 'Koyu tema', next: 'system', Icon: Moon }
};

function ThemeButton() {
  const choice = useThemeStore((s) => s.choice);
  const setChoice = useThemeStore((s) => s.setChoice);
  const { label, next, Icon } = THEMES[choice];
  const title = `${label}. ${THEMES[next].label} için basın`;
  return (
    <button type="button" className="icon-btn" aria-label={title} title={title} onClick={() => setChoice(next)}>
      <Icon size={18} strokeWidth={1.9} />
    </button>
  );
}

/** When the sources were last read, and how many of them answer. */
function Freshness() {
  const now = useNow();
  const { lastScanAt, scanKnown, sources, refreshing } = useFeedStore();
  if (!scanKnown) return null;
  const broken = sources.filter((s) => s.health !== 'healthy').length;
  const text = refreshing ? 'Kaynaklar taranıyor…' : lastScanAt ? `${formatAgo(lastScanAt, now)} tarandı` : 'Henüz taranmadı';
  return (
    <button
      type="button"
      className="bar-fresh"
      title={`${lastScanAt ? `Son tarama ${formatFull(lastScanAt)}. ` : ''}Kaynakların durumu için basın`}
      onClick={() => useSettingsStore.getState().setOpen(true, 'intelligence')}
    >
      <span>{text}</span>
      {sources.length > 0 ? (
        <span className="bar-sources" data-broken={broken > 0}>
          {broken > 0 ? (
            <>
              {broken} <span className="bar-word">kaynak </span>sessiz
            </>
          ) : (
            `${sources.length} kaynak`
          )}
        </span>
      ) : null}
    </button>
  );
}

function StatusBar() {
  const connected = useConnectionStore((s) => s.connected);
  const problem = useConnectionStore((s) => s.problem);
  const hasKey = useAuthStore((s) => s.apiKey.trim().length > 0);
  // The server refused the stream for its key; say so instead of "no connection".
  const needsKey = !connected && problem === 'unauthorized';
  const level = useEventStore((s) => s.threatLevel);
  const known = useEventStore(isLevelKnown);
  const matchArticle = useWatchlistStore((s) => s.matchArticle);
  const keywords = useWatchlistStore((s) => s.keywords);
  const watchCount = useFeedStore((s) => (keywords.length === 0 ? 0 : s.articles.filter((a) => matchArticle(a).length > 0).length));
  const threatSound = useSettingsStore((s) => s.threatSound);

  return (
    <header className="masthead">
      <div className="pill bar-brand" data-obstacle>
        <h1 className="wordmark">Wartrack</h1>
        <div className="bar-state" aria-live="polite">
          {needsKey ? (
            <button
              type="button"
              className="bar-key"
              aria-label={hasKey ? 'Anahtar geçersiz' : 'Anahtar gerekli'}
              title="Canlı akış ve yazma işlemleri operatör anahtarı ister"
              onClick={() => useSettingsStore.getState().setOpen(true, 'security')}
            >
              <KeyRound size={14} strokeWidth={2.25} aria-hidden="true" />
              <span>
                <span className="bar-key-word">Anahtar</span>
                <span className="bar-key-more"> {hasKey ? 'geçersiz' : 'gerekli'}</span>
              </span>
            </button>
          ) : (
            <span className="bar-live" data-connected={connected}>
              {connected ? 'Canlı' : 'Bağlantı yok'}
            </span>
          )}
        </div>
        <Freshness />
        {watchCount > 0 ? (
          <button type="button" className="bar-watch" aria-label={`${watchCount} izlenen haber`} title={`${watchCount} izlenen haber: ${keywords.join(', ')}`} onClick={() => useOverlayStore.getState().setDeskTab('feed')}>
            <Eye size={15} strokeWidth={2} aria-hidden="true" />
            <span>
              {watchCount}
              <span className="bar-watch-more"> izlenen haber</span>
            </span>
          </button>
        ) : null}
        <p className="bar-level" data-level={level} title={`Tehdit seviyesi ${level}/5`}>
          {known ? THREAT_LABEL[level] : ''}
        </p>
      </div>

      <div className="pill bar-tools" data-obstacle>
        <button type="button" className="icon-btn" aria-label="Ara ya da komut ver" aria-keyshortcuts="Control+K Meta+K" title="Ara ya da komut ver (Ctrl K)" onClick={() => useOverlayStore.getState().openCommandPalette()}>
          <Command size={17} strokeWidth={1.9} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-pressed={threatSound}
          aria-label="Sesli uyarı"
          title={threatSound ? 'Sesli uyarı açık, kapatmak için basın' : 'Sesli uyarı kapalı, açmak için basın'}
          onClick={() => void useSettingsStore.getState().toggleSound()}
        >
          {threatSound ? <Volume2 size={18} strokeWidth={1.9} /> : <VolumeX size={18} strokeWidth={1.9} />}
        </button>
        <ThemeButton />
        <button type="button" className="icon-btn" aria-label="Ayarları aç" title="Ayarlar" onClick={() => useSettingsStore.getState().setOpen(true)}>
          <Settings size={18} strokeWidth={1.9} />
        </button>
        <Clock />
      </div>
    </header>
  );
}

export default StatusBar;
