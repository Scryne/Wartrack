import { WifiOff } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { socket } from '../lib/socket';
import { formatAgo, formatClock } from '../lib/time';
import { useConnectionStore } from '../stores/useConnectionStore';

/** A blip that heals itself is not worth moving the page for. */
const GRACE_MS = 2_500;

/**
 * Shown when a stream that was up goes down: from here on everything on screen
 * ages, and the operator has to know since when.
 */
function ConnectionBanner() {
  const { connected, everConnected, lostAt, problem } = useConnectionStore();
  const now = useNow(1_000);
  if (connected || !everConnected || lostAt === null || problem === 'unauthorized' || now - lostAt < GRACE_MS) return null;

  return (
    <div className="banner" role="alert">
      <WifiOff size={16} strokeWidth={2} aria-hidden="true" />
      <p>
        <strong>Bağlantı koptu.</strong> Ekrandaki veriler {formatClock(lostAt)} itibarıyla ({formatAgo(new Date(lostAt).toISOString(), now)}). Kendiliğinden yeniden deneniyor.
      </p>
      <button type="button" className="btn btn-sm" onClick={() => socket.disconnect().connect()}>
        Şimdi dene
      </button>
    </div>
  );
}

export default ConnectionBanner;
