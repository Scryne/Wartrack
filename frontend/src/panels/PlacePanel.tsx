import { useMemo } from 'react';
import { ArrowUpRight, ChevronLeft } from 'lucide-react';
import { useDialog } from '../hooks/useDialog';
import { useReports } from '../hooks/useReports';
import { placeTitle, PRECISION_NOTE, type Report } from '../lib/places';
import { toSafeHref } from '../lib/safeUrl';
import { EVENT_SEVERITY, SEVERITY_LABEL } from '../lib/threat';
import { formatFull, formatMoment } from '../lib/time';
import { useEventStore } from '../stores/useEventStore';
import { useMapStore } from '../stores/useMapStore';

const PULSE = { w: 360, base: 40 };

/** When it was reported: one mark per report, taller and wider with severity. */
function Pulse({ reports, from, now }: { reports: Report[]; from: number; now: number }) {
  const x = (at: number) => 4 + ((at - from) / (now - from)) * (PULSE.w - 8);
  return (
    <svg className="pulse" viewBox={`0 0 ${PULSE.w} 60`} role="img" aria-label={`${reports.length} haberin zamana dağılımı`}>
      <path className="pulse-base" d={`M4 ${PULSE.base + 0.5}H${PULSE.w - 4}`} />
      {reports.map((r) => {
        const h = r.level >= 5 ? 32 : r.level === 4 ? 24 : r.level === 3 ? 16 : 8;
        const w = r.level >= 4 ? 5 : 3.5;
        return <rect key={r.key} className="bar" data-part={r.level >= 5 ? 'grave' : r.level === 4 ? 'critical' : r.level === 3 ? 'event' : 'news'} x={x(r.at) - w / 2} y={PULSE.base - h} width={w} height={h} rx={1} />;
      })}
      <text x={4} y={56}>
        {formatMoment(new Date(from).toISOString(), now)}
      </text>
      <text x={PULSE.w - 4} y={56} textAnchor="end">
        şimdi
      </text>
    </svg>
  );
}

function Row({ report, now }: { report: Report; now: number }) {
  const href = toSafeHref(report.link ?? '');
  const lit = useMapStore((s) => report.articleId !== null && s.hoveredArticleId === report.articleId);
  const light = (on: boolean) => useMapStore.getState().setHoveredArticle(on ? report.articleId : null);
  const when = new Date(report.at).toISOString();
  return (
    <li id={`rp-${report.key}`} className="report" data-level={report.level} data-lit={lit} onPointerEnter={() => light(true)} onPointerLeave={() => light(false)}>
      <p className="card-meta">
        {report.level >= EVENT_SEVERITY ? (
          <span className="sev" data-level={report.level}>
            {SEVERITY_LABEL[report.level]}
          </span>
        ) : null}
        <span>{report.source}</span>
        <time dateTime={when} title={formatFull(when)}>
          {formatMoment(when, now)}
        </time>
      </p>
      <h3 className="card-title" lang={report.summary ? undefined : 'en'}>
        {report.summary ?? report.title}
      </h3>
      <p className="card-original">
        {report.summary ? <span lang="en">{report.title} </span> : null}
        {report.sources > 1 ? <span className="confirmed">{report.sources} bağımsız kaynakta </span> : null}
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer">
            Haberi aç
            <ArrowUpRight size={13} strokeWidth={2.25} aria-hidden="true" />
          </a>
        ) : null}
      </p>
    </li>
  );
}

/** One place: the map shows how much and when, this page says what. */
function PlacePanel() {
  const key = useMapStore((s) => s.place);
  const { now, from, places, range, inRange } = useReports();
  const place = places.find((p) => p.key === key);
  const close = () => {
    useMapStore.getState().openPlace(null);
    useMapStore.getState().setHoveredArticle(null);
  };
  const ref = useDialog<HTMLDivElement>(key !== null, close, { trap: false });
  const shown = useMemo(() => (place ? place.reports.filter(inRange).reverse() : []), [place, inRange]);
  if (key === null) return null;

  const sources = new Set(shown.map((r) => r.source)).size;
  const grave = shown.filter((r) => r.level >= 4).length;
  const note = place ? PRECISION_NOTE[place.precision] : null;

  return (
    <div ref={ref} className="sheet-page" role="dialog" aria-labelledby="place-title">
      <div className="place-head">
        <button type="button" className="back" onClick={close}>
          <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
          Geri
        </button>
        <h2 id="place-title">{place ? placeTitle(place) : 'Bu yerde artık haber yok'}</h2>
        {place ? (
          <>
            <p className="place-sum">
              {shown.length} haber, {sources} kaynak{grave > 0 ? `, ${grave} kritik` : ''}
              {range ? '; seçili aralıkta' : ''}
            </p>
            <Pulse reports={place.reports} from={from} now={now} />
            {note ? <p className="place-note">{note}</p> : null}
          </>
        ) : (
          <p className="place-sum">Haberler şeridin gösterdiği süreden daha eski kaldı.</p>
        )}
      </div>
      <ol className="page-body reports">
        {shown.map((report) => (
          <Row key={report.key} report={report} now={now} />
        ))}
        {place && shown.length === 0 ? (
          <li className="empty">
            <p className="empty-title">Bu aralıkta haber yok</p>
            <p className="empty-body">Bu yerde toplam {place.reports.length} haber var, seçili aralığın dışında.</p>
            <button type="button" className="btn btn-sm" onClick={() => useEventStore.getState().setRange(null)}>
              Aralığı kaldır
            </button>
          </li>
        ) : null}
      </ol>
    </div>
  );
}

export default PlacePanel;
