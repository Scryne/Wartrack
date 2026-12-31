import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { apiFetch } from '../lib/api';
import { expectOk } from '../lib/failure';
import { hasDisallowedScript, sanitizeTextOutput } from '../lib/textGuard';

interface WireSummary {
  id: number;
  source: string;
  aiSummary: string;
}

const TURN_MS = 9_000;
const POLL_MS = 60_000;

/**
 * The latest Turkish summaries, one at a time like a wire desk. The scrolling
 * strip this replaces could not be read faster or slower than it moved.
 */
function SummaryTicker({ expected = false }: { /** The list already carries summaries, so keep the box's place while they load. */ expected?: boolean }) {
  const [items, setItems] = useState<WireSummary[]>([]);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const [answered, setAnswered] = useState(false);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [paused, setPaused] = useState(reducedMotion);
  const held = useRef(false);

  const fetchLatest = useCallback(async () => {
    try {
      const response = await expectOk(await apiFetch('/api/summarize/latest?limit=8'));
      const data = (await response.json()) as WireSummary[];
      setItems(
        data
          .map((item) => ({ ...item, aiSummary: sanitizeTextOutput(String(item.aiSummary ?? '')) }))
          .filter((item) => item.aiSummary.length > 0 && !hasDisallowedScript(item.aiSummary))
      );
      setFailed(false);
      setAnswered(true);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void fetchLatest();
    const timer = setInterval(() => void fetchLatest(), POLL_MS);
    return () => clearInterval(timer);
  }, [fetchLatest]);

  useEffect(() => {
    if (paused || items.length < 2) return;
    const timer = setInterval(() => {
      if (!held.current && !document.hidden) setIndex((i) => i + 1);
    }, TURN_MS);
    return () => clearInterval(timer);
  }, [paused, items.length]);

  const step = (by: number) => {
    setPaused(true);
    setIndex((i) => (i + by + items.length) % items.length);
  };
  const current = items.length > 0 ? items[index % items.length] : undefined;

  // Nothing to read yet is not worth a box at the top of the list.
  if (!current && !failed) return expected && !answered ? <div className="wire wire-wait" aria-hidden="true" /> : null;

  return (
    <aside
      className="wire"
      aria-label="Son özetler"
      onPointerEnter={() => {
        held.current = true;
      }}
      onPointerLeave={() => {
        held.current = false;
      }}
    >
      <div className="wire-head">
        <span>Son özetler</span>
        {items.length > 1 ? (
          <span className="wire-nav">
            <span className="wire-pos">
              {(index % items.length) + 1}/{items.length}
            </span>
            <button type="button" className="icon-btn icon-btn-sm" aria-label="Önceki özet" onClick={() => step(-1)}>
              <ChevronLeft size={15} strokeWidth={2} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              aria-label={paused ? 'Özetleri sürdür' : 'Özetleri durdur'}
              title={paused ? 'Sürdür' : 'Durdur'}
              onClick={() => setPaused((v) => !v)}
            >
              {paused ? <Play size={14} strokeWidth={2} /> : <Pause size={14} strokeWidth={2} />}
            </button>
            <button type="button" className="icon-btn icon-btn-sm" aria-label="Sonraki özet" onClick={() => step(1)}>
              <ChevronRight size={15} strokeWidth={2} />
            </button>
          </span>
        ) : null}
      </div>
      <p className="wire-text" key={current?.id ?? 'none'} title={current?.aiSummary}>
        {current ? (
          <>
            <strong>{current.source}</strong> {current.aiSummary}
          </>
        ) : (
          'Özetler alınamadı, bir dakika içinde yeniden denenecek.'
        )}
      </p>
    </aside>
  );
}

export default SummaryTicker;
