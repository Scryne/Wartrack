import { useEffect } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { useDialog } from '../hooks/useDialog';
import { useNow } from '../hooks/useNow';
import { describeBriefSource, parseBrief } from '../lib/brief';
import { downloadSitRep } from '../lib/sitrep';
import { formatAgo, formatFull } from '../lib/time';
import { useBriefStore } from '../stores/useBriefStore';
import { useOverlayStore } from '../stores/useOverlayStore';

/** Matches the server's cache; asks without `force`, so an unchanged situation costs nothing. */
const REFRESH_MS = 90_000;

function BriefPanel() {
  const open = useOverlayStore((s) => s.briefOpen);
  const { brief, loading, error, fetchBrief } = useBriefStore();
  const now = useNow();
  const close = () => useOverlayStore.getState().setBriefOpen(false);
  const ref = useDialog<HTMLDivElement>(open, close, { trap: false });

  useEffect(() => {
    if (!open) return;
    void fetchBrief();
    const timer = setInterval(() => {
      if (!document.hidden) void fetchBrief();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [open, fetchBrief]);

  if (!open) return null;

  return (
    <div ref={ref} className="drawer drawer-brief" role="dialog" aria-labelledby="brief-title">
      <div className="drawer-head">
        <h2 id="brief-title">Durum özeti</h2>
        <button type="button" className="icon-btn" aria-label="Durum özetini kapat" onClick={close}>
          <X size={17} strokeWidth={1.75} />
        </button>
      </div>

      <div className="drawer-body brief" tabIndex={0} aria-busy={loading}>
        {error ? (
          <div className="notice" role="alert">
            <p>
              {brief ? 'Özet yenilenemedi, önceki metin gösteriliyor. ' : 'Özet alınamadı. '}
              {error}
            </p>
          </div>
        ) : null}
        {!brief && loading ? [0, 1, 2].map((n) => <div key={n} className="skeleton skeleton-brief" />) : null}
        {brief
          ? parseBrief(brief.text).map((section) => (
              <section key={section.key}>
                <h3>{section.title}</h3>
                {/* Keyed by position, not content: model output can legitimately
                    repeat a line, and duplicate keys break reconciliation. */}
                {section.bullets.length > 0 ? (
                  <ul>
                    {section.bullets.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                ) : null}
                {section.paragraphs.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
                {/* Describes the missing text, never the world. */}
                {section.bullets.length + section.paragraphs.length === 0 ? <p className="hint">Bu bölüm için metin gelmedi.</p> : null}
              </section>
            ))
          : null}
      </div>

      <footer className="drawer-foot">
        <p title={formatFull(brief?.generatedAt)}>
          {brief ? (
            <>
              {describeBriefSource(brief)}
              <br />
              {formatAgo(brief.generatedAt, now)} yazıldı
            </>
          ) : null}
        </p>
        <button type="button" className="icon-btn" aria-label="24 saatlik raporu indir" title="24 saatlik raporu indir (.md)" onClick={() => void downloadSitRep()}>
          <Download size={16} strokeWidth={1.75} />
        </button>
        <button type="button" className="btn" disabled={loading} onClick={() => void fetchBrief(true)}>
          <RefreshCw size={14} strokeWidth={1.9} className={loading ? 'spin' : undefined} aria-hidden="true" />
          {loading ? 'Yazılıyor…' : 'Yeniden yaz'}
        </button>
      </footer>
    </div>
  );
}

export default BriefPanel;
