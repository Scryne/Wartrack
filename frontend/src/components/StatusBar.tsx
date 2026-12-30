import { useEffect, useState } from 'react';
import { KeyRound, Monitor, Moon, Search, Settings, Sun, Volume2, VolumeX } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { THREAT_LABEL } from '../lib/threat';
import { formatAgo, formatFull } from '../lib/time';
import { useAuthStore } from '../stores/useAuthStore';
import { useConnectionStore } from '../stores/useConnectionStore';
import { useEventStore } from '../stores/useEventStore';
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
      <Icon size={17} strokeWidth={1.75} />
    </button>
  );
}

/** When the sources were last read, and how many of them answer. */
function Freshness() {
  const now = useNow();
  const { lastScanAt, scanKnown, sources, refreshing } = useFeedStore();
  if (!scanKnown) return null;
  const broken = sources.filter((s) => s.health !== 'healthy').length;
  const text = refreshing ? 'Kaynaklar taranıyor…' : lastScanAt ? `Tarandı ${formatAgo(lastScanAt, now)}` : 'Bu oturumda taranmadı';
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
          {sources.length - broken}/{sources.length} kaynak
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
  const matchArticle = useWatchlistStore((s) => s.matchArticle);
  const keywords = useWatchlistStore((s) => s.keywords);
  const watchCount = useFeedStore((s) => (keywords.length === 0 ? 0 : s.articles.filter((a) => matchArticle(a).length > 0).length));
  const threatSound = useSettingsStore((s) => s.threatSound);

  return (
    <header className="bar">
      <h1 className="wordmark">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M2 17.5h20" />
          <path d="M5 17.5v-3M9 17.5V8M13 17.5v-6M17 17.5V4" />
        </svg>
        Wartracker
      </h1>

      <p className="bar-level" data-level={level} title={`Tehdit seviyesi ${level}/5`}>
        <span className="bar-level-n">{level}</span>
        <span>{THREAT_LABEL[level]}</span>
      </p>

      <div className="bar-state" aria-live="polite">
        {needsKey ? (
          <button
            type="button"
            className="bar-key"
            title="Canlı akış ve yazma işlemleri operatör anahtarı ister"
            onClick={() => useSettingsStore.getState().setOpen(true, 'security')}
          >
            <KeyRound size={14} strokeWidth={2} aria-hidden="true" />
            {hasKey ? 'Anahtar geçersiz' : 'Anahtar gerekli'}
          </button>
        ) : (
          <span className="bar-live" data-connected={connected}>
            {connected ? 'Canlı' : 'Bağlantı yok'}
          </span>
        )}
      </div>

      <Freshness />

      {watchCount > 0 ? (
        <button type="button" className="bar-watch" title={`İzlenen: ${keywords.join(', ')}`} onClick={() => useOverlayStore.getState().setDeskTab('feed')}>
          {watchCount} izlenen haber
        </button>
      ) : null}

      <span className="bar-space" />

      <button type="button" className="bar-search" aria-label="Ara ya da komut ver, Ctrl K" aria-keyshortcuts="Control+K Meta+K" onClick={() => useOverlayStore.getState().openCommandPalette()}>
        <Search size={16} strokeWidth={1.75} aria-hidden="true" />
        <span>Ara ya da komut ver</span>
        <kbd>Ctrl K</kbd>
      </button>

      <Clock />

      <button
        type="button"
        className="icon-btn"
        aria-pressed={threatSound}
        aria-label="Sesli uyarı"
        title={threatSound ? 'Sesli uyarı açık, kapatmak için basın' : 'Sesli uyarı kapalı, açmak için basın'}
        onClick={() => void useSettingsStore.getState().toggleSound()}
      >
        {threatSound ? <Volume2 size={17} strokeWidth={1.75} /> : <VolumeX size={17} strokeWidth={1.75} />}
      </button>
      <ThemeButton />
      <button type="button" className="icon-btn" aria-label="Ayarları aç" title="Ayarlar" onClick={() => useSettingsStore.getState().setOpen(true)}>
        <Settings size={17} strokeWidth={1.75} />
      </button>
    </header>
  );
}

export default StatusBar;
