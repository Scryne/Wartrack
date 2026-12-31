import { useEffect } from 'react';
import { FileText } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { situationHeadline } from '../lib/headline';
import { CONFIDENCE_LABEL, THREAT_LABEL, TREND_LABEL, type ThreatLevel } from '../lib/threat';
import { formatAgo, parseTimestamp } from '../lib/time';
import { isLevelKnown, useEventStore } from '../stores/useEventStore';
import { useFeedStore } from '../stores/useFeedStore';
import { useOverlayStore } from '../stores/useOverlayStore';

/** The analysis is cheap to compute server-side; one minute keeps it honest. */
const THREAT_POLL_MS = 60_000;
/** Older than this and "son bir saatte 0" means nobody looked, not calm. */
const STALE_MS = 2 * 3_600_000;
const count = (value: number | undefined) => value?.toLocaleString('tr-TR') ?? '–';
const LEVELS: ThreatLevel[] = [1, 2, 3, 4, 5];

function SituationPanel() {
  const now = useNow();
  const level = useEventStore((s) => s.threatLevel);
  const threat = useEventStore((s) => s.threat);
  const known = useEventStore(isLevelKnown);
  const failed = useEventStore((s) => s.threatFailed) && !threat;
  const events = useEventStore((s) => s.events);
  const fetchThreat = useEventStore((s) => s.fetchThreat);
  const { lastScanAt, scanKnown, refreshing, refresh } = useFeedStore();
  const briefOpen = useOverlayStore((s) => s.briefOpen);

  useEffect(() => {
    void fetchThreat();
    const timer = setInterval(() => void fetchThreat(), THREAT_POLL_MS);
    return () => clearInterval(timer);
  }, [fetchThreat]);

  const scanned = parseTimestamp(lastScanAt);
  const stale = scanKnown && !(now - scanned < STALE_MS);
  const metrics = threat?.metrics;

  return (
    <section className="situation" data-obstacle data-wait={!threat} data-level={known ? level : 0} aria-labelledby="situation-title">
      <div className="scale" role="img" aria-label={known ? `Tehdit seviyesi 5 üzerinden ${level}: ${THREAT_LABEL[level]}` : 'Tehdit seviyesi henüz bilinmiyor'}>
        {LEVELS.map((n) => (
          <i key={n} data-on={known && n <= level} data-current={known && n === level} />
        ))}
        <b>{known ? THREAT_LABEL[level] : 'Seviye bilinmiyor'}</b>
        {known ? <span>Seviye {level}/5</span> : null}
      </div>

      <h2 id="situation-title">{failed ? 'Durum alınamadı' : situationHeadline(threat, events, now)}</h2>

      {failed ? (
        <p className="situation-stale">
          Sunucu analizi göndermedi. Dakikada bir yeniden denenir.{' '}
          <button type="button" className="link" onClick={() => void fetchThreat()}>
            Şimdi dene
          </button>
        </p>
      ) : null}

      {stale && !failed ? (
        <p className="situation-stale">
          {Number.isFinite(scanned) ? `Kaynaklar en son ${formatAgo(lastScanAt, now)} okundu` : 'Kaynaklar sunucu açıldığından beri okunmadı'}; sayılar şu anı
          göstermiyor olabilir.{' '}
          <button type="button" className="link" disabled={refreshing} onClick={() => void refresh()}>
            {refreshing ? 'Taranıyor…' : 'Şimdi tara'}
          </button>
        </p>
      ) : null}

      <dl className="figures" aria-busy={!threat}>
        <div>
          <dt>kritik, 24 saat</dt>
          <dd>{count(metrics?.criticalEventsLast24h)}</dd>
        </div>
        <div>
          <dt>kritik, son 1 saat</dt>
          <dd>{count(metrics?.criticalEventsLast1h)}</dd>
        </div>
        <div>
          <dt>olay, 6 saat{threat ? `: ${TREND_LABEL[threat.temporalTrend].toLocaleLowerCase('tr')}` : ''}</dt>
          <dd>
            {count(metrics?.recent6hCount)}
            {metrics ? <small>önceki {count(metrics.prior6hCount)}</small> : null}
          </dd>
        </div>
      </dl>

      <div className="situation-foot">
        <button type="button" className="btn btn-light" aria-pressed={briefOpen} onClick={() => useOverlayStore.getState().setBriefOpen(!briefOpen)}>
          <FileText size={16} strokeWidth={2} aria-hidden="true" />
          Durum özeti
        </button>
        <details className="why">
          <summary>{threat ? `Seviye neden ${level}?` : 'Seviye nasıl bulunur?'}</summary>
          {threat ? (
            <>
              <ul>
                {threat.drivers.map((driver) => (
                  <li key={`${driver.factor}-${driver.description}`}>{driver.description}</li>
                ))}
              </ul>
              <p>
                Güven {CONFIDENCE_LABEL[threat.confidence]}: {threat.metrics.corroboratedClustersCount} olay birden fazla bağımsız kaynakta. Hesap{' '}
                {formatAgo(threat.calculatedAt, now)} yapıldı.
              </p>
            </>
          ) : (
            <p>Son 24 saatin olaylarından, şiddet ve teyitle hesaplanır. Sunucudan henüz analiz gelmedi.</p>
          )}
        </details>
      </div>
    </section>
  );
}

export default SituationPanel;
