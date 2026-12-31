import { useEffect, useMemo, useRef } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { AREAS, areaOf } from '../lib/areas';
import { toSafeHref } from '../lib/safeUrl';
import { SEVERITY_LABEL, toLevel } from '../lib/threat';
import { formatFull, formatMoment } from '../lib/time';
import { useEventStore, type Corroboration } from '../stores/useEventStore';
import { useOverlayStore } from '../stores/useOverlayStore';
import type { Event } from '../types';
import { eventsInRange } from '../lib/eventsInRange';

function EventRow({ event, now, unread, selected, corroboration }: { event: Event; now: number; unread: boolean; selected: boolean; corroboration?: Corroboration }) {
  const ref = useRef<HTMLLIElement>(null);
  const level = toLevel(event.severity);
  const area = AREAS.find((a) => a.id === areaOf(event.lat, event.lng));
  const where = event.placeName ? (event.placePrecision === 'country' ? `${event.placeName} geneli` : event.placeName) : area?.name;
  const safeHref = toSafeHref(event.link);
  const placed = typeof event.lat === 'number' && typeof event.lng === 'number';
  const sources = corroboration?.independentSourceCount ?? 1;

  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  return (
    <li ref={ref} className="event" data-level={level} data-selected={selected} data-unread={unread}>
      <button
        type="button"
        className="event-main"
        aria-expanded={selected}
        onClick={() => useEventStore.getState().select(selected ? null : event.id)}
      >
        <span className="event-meta">
          <b>{where}</b>
          <span className="sev" data-level={level}>
            {SEVERITY_LABEL[level]}
          </span>
          {unread ? <span className="event-new">Yeni</span> : null}
          <time dateTime={event.createdAt} title={formatFull(event.createdAt)}>
            {formatMoment(event.createdAt, now)}
          </time>
        </span>
        <span className="event-title" lang="en">
          {event.title || 'Başlıksız haber'}
        </span>
        <span className="event-source">
          {event.source ?? 'Kaynak belirtilmedi'}
          {sources > 1 ? `, ${sources} bağımsız kaynakta` : ''}
          {corroboration?.conflictingReports ? ', kaynaklar çelişiyor' : ''}
        </span>
      </button>
      {selected ? (
        <div className="event-detail">
          {event.description ? <p lang="en">{event.description}</p> : null}
          {sources > 1 && corroboration ? <p>Bildirenler: {corroboration.sources.join(', ')}</p> : null}
          <p className="event-actions">
            {safeHref ? (
              <a className="btn btn-sm" href={safeHref} target="_blank" rel="noopener noreferrer">
                Haberi aç
                <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
              </a>
            ) : (
              <span className="hint">Haber arşivden düşmüş, bağlantısı yok.</span>
            )}
            {placed ? (
              <button type="button" className="btn btn-sm phone-only" onClick={() => useOverlayStore.getState().setMobileView('map')}>
                Haritada gör
              </button>
            ) : (
              <span className="hint">Yeri belirlenemedi.</span>
            )}
          </p>
        </div>
      ) : null}
    </li>
  );
}

const WINDOW_TEXT: Record<number, string> = { 24: 'son 24 saatte', 48: 'son 2 günde', 168: 'son 7 günde' };

function EventPanel() {
  const now = useNow();
  const { events, truncated, windowHours, range, unread, unreadCount, selectedId, corroboration, loading, loaded, failed } = useEventStore();
  const { fetchEvents, markAllRead, setRange } = useEventStore.getState();
  const visible = useMemo(() => eventsInRange(events, range), [events, range]);

  return (
    <div className="desk-pane">
      <div className="pane-tools">
        {range ? (
          <button type="button" className="chip" onClick={() => setRange(null)}>
            {formatMoment(new Date(range.from).toISOString(), now)} – {formatMoment(new Date(range.to).toISOString(), now)}
            <X size={13} strokeWidth={2.25} aria-hidden="true" />
            <span className="sr-only">aralığını kaldır</span>
          </button>
        ) : null}
        <p className="pane-count">
          {visible.length.toLocaleString('tr-TR')} olay {range ? 'bu aralıkta' : WINDOW_TEXT[windowHours]}
          {truncated ? ' (en yenileri)' : ''}
        </p>
        {unreadCount > 0 ? (
          <button type="button" className="link" onClick={markAllRead}>
            {unreadCount} yeniyi okundu say
          </button>
        ) : null}
      </div>

      {failed ? (
        <div className={events.length > 0 ? 'notice' : 'empty'} role="alert">
          <p className={events.length > 0 ? undefined : 'empty-title'}>Olaylar alınamadı.</p>
          <p className="empty-body">{events.length > 0 ? 'Son bilinen liste gösteriliyor.' : 'Sunucunun çalıştığını kontrol edin.'}</p>
          <button type="button" className="btn btn-sm" onClick={() => void fetchEvents()}>
            Tekrar dene
          </button>
        </div>
      ) : null}

      <ol className="pane-list" aria-busy={loading} aria-label="Olaylar">
        {!loaded && !failed ? [0, 1, 2, 3, 4, 5].map((n) => <li key={n} className="skeleton skeleton-event" aria-hidden="true" />) : null}
        {loaded && !failed && visible.length === 0 ? (
          <li className="empty">
            <p className="empty-title">{range ? 'Bu aralıkta olay yok' : `Olay yok, ${WINDOW_TEXT[windowHours]}`}</p>
            <p className="empty-body">
              {range ? 'Zaman şeridinde başka bir aralık işaretleyin.' : 'Bölgedeki bir haber saldırı, füze ya da nükleer gelişme bildirince burada, şeritte ve haritada görünür.'}
            </p>
            {range ? (
              <button type="button" className="btn btn-sm" onClick={() => setRange(null)}>
                Tüm olayları göster
              </button>
            ) : null}
          </li>
        ) : null}
        {visible.map((event) => (
          <EventRow
            key={event.id}
            event={event}
            now={now}
            unread={unread.has(event.id)}
            selected={event.id === selectedId}
            corroboration={corroboration.get(event.id)}
          />
        ))}
      </ol>
    </div>
  );
}

export default EventPanel;
