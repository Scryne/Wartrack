import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { AREAS, areaOf, type AreaId } from '../lib/areas';
import { SEVERITY_LABEL, toLevel } from '../lib/threat';
import { formatClock, formatDayMonth, formatMoment, istanbulMidnights, parseTimestamp } from '../lib/time';
import { EVENT_WINDOWS, useEventStore, type EventWindow, type TimeRange } from '../stores/useEventStore';
import { useMapStore } from '../stores/useMapStore';
import { useOverlayStore } from '../stores/useOverlayStore';
import type { Event } from '../types';

const HOUR = 3_600_000;
const LANE = 26;
const TICK_HEIGHT = { 1: 5, 2: 6, 3: 9, 4: 16, 5: 22 } as const;
/** Room after "now", so the newest event is not drawn on the frame. */
const LEAD = 0.015;
const WINDOW_LABEL: Record<EventWindow, string> = { 24: '24 saat', 48: '2 gün', 168: '7 gün' };
const PRESETS = [1, 6, 24];

interface Tick {
  event: Event;
  at: number;
  lane: AreaId;
}

function sameRange(range: TimeRange | null, hours: number, now: number): boolean {
  return range !== null && Math.abs(range.to - now) < 90_000 && Math.abs(range.to - range.from - hours * HOUR) < 90_000;
}

/**
 * Where and when, on one strip: a lane per stretch of map, a stroke per event,
 * taller and hotter with severity. Marking a stretch of time narrows the event
 * list and the map to it.
 */
function TimelinePanel() {
  const now = useNow();
  const { events, windowHours, range, selectedId, loaded, failed } = useEventStore();
  const { setRange, setWindow, select } = useEventStore.getState();
  const plotRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<Tick | null>(null);
  const [drag, setDrag] = useState<TimeRange | null>(null);
  const pressed = useRef<{ x: number; at: number } | null>(null);

  useEffect(() => {
    const node = plotRef.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setWidth(node.clientWidth));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const span = windowHours * HOUR;
  const from = now - span;
  const to = now + span * LEAD;
  const x = useCallback((t: number) => ((t - from) / (to - from)) * width, [from, to, width]);
  const timeAt = (clientX: number) => {
    const box = plotRef.current?.getBoundingClientRect();
    const ratio = box ? (clientX - box.left) / box.width : 0;
    return Math.min(now, Math.max(from, from + ratio * (to - from)));
  };

  const ticks = useMemo<Tick[]>(
    () =>
      events
        .map((event) => ({ event, at: parseTimestamp(event.createdAt), lane: areaOf(event.lat, event.lng) }))
        .filter((t) => Number.isFinite(t.at))
        // Drawn mildest first, so a critical stroke is never covered.
        .sort((a, b) => Number(a.event.severity) - Number(b.event.severity)),
    [events]
  );
  const visible = ticks.filter((t) => t.at >= from);
  const counts = new Map<AreaId, number>();
  for (const tick of visible) counts.set(tick.lane, (counts.get(tick.lane) ?? 0) + 1);
  const lanes = AREAS.filter((area) => area.id !== 'diger' || counts.has('diger'));
  const laneTop = (id: AreaId) => lanes.findIndex((l) => l.id === id) * LANE;
  const height = lanes.length * LANE;

  // Never closer than ~64 px, whatever the window and the panel are.
  const step = [1, 3, 6, 12, 24].find((h) => (h * HOUR) / (to - from) * width >= 64) ?? 24;
  const hours: number[] = [];
  if (width > 0) {
    for (const midnight of istanbulMidnights(from - 24 * HOUR, to)) {
      for (let h = 0; h < 24; h += step) {
        const t = midnight + h * HOUR;
        if (t > from && t < now) hours.push(t);
      }
    }
  }
  const isMidnight = (t: number) => formatClock(t) === '00:00';
  const shown = drag ?? range;

  const nearest = (clientX: number, clientY: number): Tick | null => {
    const box = plotRef.current?.getBoundingClientRect();
    if (!box) return null;
    const lane = lanes[Math.floor((clientY - box.top) / LANE)];
    let best: Tick | null = null;
    let distance = 9;
    for (const tick of visible) {
      if (tick.lane !== lane?.id) continue;
      const d = Math.abs(x(tick.at) - (clientX - box.left));
      if (d <= distance) {
        best = tick;
        distance = d;
      }
    }
    return best;
  };

  const nudge = (edge: 'from' | 'to', by: number) => {
    if (!range) return;
    const next = { ...range, [edge]: range[edge] + by };
    if (next.to - next.from < HOUR / 2 || next.from < from || next.to > now + 60_000) return;
    setRange(next);
  };

  return (
    <section className="strip" aria-label="Olay şeridi">
      <header className="strip-head">
        <h2>Olay şeridi</h2>
        <p className="strip-state" role="status">
          {failed && events.length === 0
            ? 'Olaylar alınamadı'
            : range
              ? `${visible.filter((t) => t.at >= range.from && t.at <= range.to).length} olay işaretli, harita bu aralığı gösteriyor`
              : loaded && visible.length === 0
                ? 'Bu sürede olay yok'
                : 'Aralık seçmek için sürükleyin'}
        </p>
        {range ? (
          <button type="button" className="chip" onClick={() => setRange(null)}>
            Aralığı kaldır
            <X size={13} strokeWidth={2.25} aria-hidden="true" />
          </button>
        ) : null}
        <div className="strip-presets" role="group" aria-label="Aralık işaretle">
          {PRESETS.filter((h) => h < windowHours).map((h) => (
            <button key={h} type="button" className="filter" aria-pressed={sameRange(range, h, now)} onClick={() => setRange(sameRange(range, h, now) ? null : { from: now - h * HOUR, to: now })}>
              Son {h} sa
            </button>
          ))}
        </div>
        <div className="segment" role="group" aria-label="Şeridin uzunluğu">
          {EVENT_WINDOWS.map((h) => (
            <button key={h} type="button" aria-pressed={windowHours === h} onClick={() => setWindow(h)}>
              {WINDOW_LABEL[h]}
            </button>
          ))}
        </div>
      </header>

      <div className="strip-body">
        <ul className="strip-lanes">
          {lanes.map((area) => (
            <li key={area.id} style={{ height: LANE }}>
              {area.bounds ? (
                <button
                  type="button"
                  title={`Haritayı ${area.name} üzerine getir`}
                  onClick={() => area.bounds && useMapStore.getState().goTo({ kind: 'bounds', bounds: area.bounds })}
                >
                  {area.name}
                </button>
              ) : (
                <span>{area.name}</span>
              )}
              <b>{counts.get(area.id) ?? 0}</b>
            </li>
          ))}
        </ul>

        <div className="strip-plot">
          <div
            ref={plotRef}
            className="strip-surface"
            style={{ height }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              pressed.current = { x: e.clientX, at: timeAt(e.clientX) };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!pressed.current) {
                setHovered(nearest(e.clientX, e.clientY));
                return;
              }
              if (Math.abs(e.clientX - pressed.current.x) < 5) return;
              const at = timeAt(e.clientX);
              setHovered(null);
              setDrag({ from: Math.min(at, pressed.current.at), to: Math.max(at, pressed.current.at) });
            }}
            onPointerUp={(e) => {
              if (drag) setRange(drag);
              else if (pressed.current) {
                const tick = nearest(e.clientX, e.clientY);
                if (tick) {
                  if (window.matchMedia('(min-width: 860px)').matches) useOverlayStore.getState().setDeskTab('events');
                  select(tick.event.id);
                } else setRange(null);
              }
              pressed.current = null;
              setDrag(null);
            }}
            onPointerCancel={() => {
              pressed.current = null;
              setDrag(null);
            }}
            onPointerLeave={() => setHovered(null)}
          >
            {width > 0 ? (
              <svg width={width} height={height} role="img" aria-label={`${WINDOW_LABEL[windowHours]} içinde ${visible.length} olay: ${lanes.map((l) => `${l.name} ${counts.get(l.id) ?? 0}`).join(', ')}`}>
                {lanes.map((area, i) => (
                  <line key={area.id} className="strip-base" x1={0} x2={width} y1={(i + 1) * LANE - 0.5} y2={(i + 1) * LANE - 0.5} />
                ))}
                {hours.map((t) => (
                  <line key={t} className={isMidnight(t) ? 'strip-day' : 'strip-hour'} x1={x(t)} x2={x(t)} y1={0} y2={height} />
                ))}
                {shown ? <rect className="strip-range" x={x(shown.from)} y={0} width={Math.max(1, x(shown.to) - x(shown.from))} height={height} /> : null}
                {visible.map(({ event, at, lane }) => {
                  const level = toLevel(event.severity);
                  const outside = shown && (at < shown.from || at > shown.to);
                  return (
                    <rect
                      key={event.id}
                      className="tick"
                      data-level={level}
                      data-outside={Boolean(outside)}
                      data-selected={event.id === selectedId}
                      x={x(at) - 1.5}
                      y={laneTop(lane) + LANE - 1 - TICK_HEIGHT[level]}
                      width={event.id === selectedId ? 5 : 3}
                      height={TICK_HEIGHT[level]}
                      rx={1}
                    />
                  );
                })}
                <line className="strip-now" x1={x(now)} x2={x(now)} y1={0} y2={height} />
              </svg>
            ) : null}

            {range && !drag && width > 0
              ? (['from', 'to'] as const).map((edge) => (
                  <span
                    key={edge}
                    className="strip-handle"
                    style={{ left: x(range[edge]) }}
                    role="slider"
                    tabIndex={0}
                    aria-label={edge === 'from' ? 'Aralığın başı' : 'Aralığın sonu'}
                    aria-valuemin={Math.round(from / 60_000)}
                    aria-valuemax={Math.round(now / 60_000)}
                    aria-valuenow={Math.round(range[edge] / 60_000)}
                    aria-valuetext={formatMoment(new Date(range[edge]).toISOString(), now)}
                    onKeyDown={(e) => {
                      const by = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
                      if (!by) return;
                      e.preventDefault();
                      nudge(edge, by * (e.shiftKey ? 6 : 1) * HOUR);
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      // Dragging an edge is dragging a new range from the other one.
                      pressed.current = { x: -1000, at: edge === 'from' ? range.to : range.from };
                      plotRef.current?.setPointerCapture(e.pointerId);
                    }}
                  />
                ))
              : null}

            {hovered ? (
              <div className="strip-tip" data-side={x(hovered.at) > width / 2 ? 'left' : 'right'} style={{ left: x(hovered.at), bottom: height - laneTop(hovered.lane) }}>
                <p>
                  <span className="sev" data-level={toLevel(hovered.event.severity)}>
                    {SEVERITY_LABEL[toLevel(hovered.event.severity)]}
                  </span>{' '}
                  {formatMoment(hovered.event.createdAt, now)}, {hovered.event.source}
                </p>
                <p lang="en">{hovered.event.title}</p>
              </div>
            ) : null}
          </div>

          <div className="strip-axis" aria-hidden="true">
            {hours.map((t) => (
              <span key={t} style={{ left: x(t) }} data-day={isMidnight(t)} hidden={x(now) - x(t) < 58}>
                {isMidnight(t) ? formatDayMonth(t) : formatClock(t)}
              </span>
            ))}
            <span className="strip-axis-now" style={{ left: x(now) }}>
              şimdi
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default TimelinePanel;
