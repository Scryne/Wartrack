import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Rows3, X } from 'lucide-react';
import { PHONE, useMediaQuery } from '../hooks/useMediaQuery';
import { useReports } from '../hooks/useReports';
import { AREAS, areaOf, type AreaId } from '../lib/areas';
import { useLastLook } from '../lib/lastLook';
import { tally, type Report, type Tally } from '../lib/places';
import { formatClock, formatDayMonth, formatMoment, istanbulMidnights } from '../lib/time';
import { EVENT_WINDOWS, useEventStore, type EventWindow, type TimeRange } from '../stores/useEventStore';
import { useMapStore } from '../stores/useMapStore';
import { useOverlayStore } from '../stores/useOverlayStore';

const HOUR = 3_600_000;
/** Room after "now", so the newest hour is not drawn on the frame. */
const LEAD = 0.012;
const WINDOW_LABEL: Record<EventWindow, string> = { 24: '24 saat', 48: '2 gün', 168: '7 gün' };
/** Hours in one bar: always about fifty of them. */
const BIN: Record<EventWindow, number> = { 24: 0.5, 48: 1, 168: 3 };
const PRESETS = [1, 6, 24];
/** One sweep over the window takes about this long. */
const SWEEP_MS = 14_000;
const FRAME_MS = 160;

const KINDS: Array<{ part: keyof Tally; label: string }> = [
  { part: 'event', label: 'olay' },
  { part: 'critical', label: 'kritik' },
  { part: 'grave', label: 'çok ağır' }
];

interface Bin {
  from: number;
  to: number;
  reports: Report[];
  tally: Tally;
}

function sameRange(range: TimeRange | null, hours: number, now: number): boolean {
  return range !== null && Math.abs(range.to - now) < 90_000 && Math.abs(range.to - range.from - hours * HOUR) < 90_000;
}

const eventsIn = (t: Tally) => t.event + t.critical + t.grave;

function countText(t: Tally): string {
  const events = eventsIn(t);
  const parts = [events > 0 ? `${events} olay` : 'olay yok'];
  if (t.critical + t.grave > 0) parts.push(`${t.critical + t.grave} kritik`);
  parts.push(`${t.news} haber`);
  return parts.join(', ');
}

/** Bars of one row. Events stand on the line, other news hangs below it. */
function Bars({ bins, x, base, up, down, peak, newsPeak, shown }: { bins: Bin[]; x: (t: number) => number; base: number; up: number; down: number; peak: number; newsPeak: number; shown: TimeRange | null }) {
  return (
    <>
      {bins.map((bin) => {
        const left = x(bin.from) + 1;
        const width = Math.max(1.5, x(bin.to) - x(bin.from) - 2);
        const mid = (bin.from + bin.to) / 2;
        const outside = shown !== null && (mid < shown.from || mid > shown.to);
        let y = base;
        return (
          <g key={bin.from} data-outside={outside}>
            {KINDS.map(({ part }) => {
              if (bin.tally[part] === 0) return null;
              const h = Math.max(2.5, (bin.tally[part] / peak) * up);
              y -= h;
              return <rect key={part} className="bar" data-part={part} x={left} y={y} width={width} height={Math.max(1.5, h - 1)} rx={1} />;
            })}
            {bin.tally.news > 0 ? <rect className="bar" data-part="news" x={left} y={base + 2} width={width} height={Math.max(1.5, (bin.tally.news / newsPeak) * down)} rx={1} /> : null}
          </g>
        );
      })}
    </>
  );
}

function TimelinePanel() {
  const { now, reports, range } = useReports();
  const { windowHours, events, loaded, failed } = useEventStore();
  const { setRange, setWindow, select } = useEventStore.getState();
  const lastLook = useLastLook((s) => s.at);
  const phone = useMediaQuery(PHONE);
  const filtered = useMapStore((s) => s.legendFilters.length > 0);
  const plotRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<{ bin: Bin; area: AreaId | null } | null>(null);
  const [drag, setDrag] = useState<TimeRange | null>(null);
  const [split, setSplit] = useState(false);
  const [playing, setPlaying] = useState(false);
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

  const rows = useMemo(() => {
    const size = BIN[windowHours] * HOUR;
    const n = Math.round(span / size);
    const make = (list: Report[]): Bin[] => {
      const bins: Bin[] = Array.from({ length: n }, (_, i) => ({ from: from + i * size, to: from + (i + 1) * size, reports: [], tally: tally([]) }));
      for (const r of list) bins[Math.min(n - 1, Math.max(0, Math.floor((r.at - from) / size)))].reports.push(r);
      for (const bin of bins) bin.tally = tally(bin.reports);
      return bins;
    };
    const byArea = new Map<AreaId, Report[]>();
    for (const r of reports) {
      const id = areaOf(r.lat, r.lng);
      const list = byArea.get(id);
      if (list) list.push(r);
      else byArea.set(id, [r]);
    }
    return { all: make(reports), areas: AREAS.filter((a) => a.id !== 'diger' || byArea.has('diger')).map((area) => ({ area, list: byArea.get(area.id) ?? [], bins: make(byArea.get(area.id) ?? []) })) };
  }, [reports, from, span, windowHours]);

  const total = useMemo(() => tally(reports), [reports]);
  const shown = drag ?? range;
  const marked = useMemo(() => (shown ? tally(reports.filter((r) => r.at >= shown.from && r.at <= shown.to)) : null), [reports, shown]);

  // Playing sweeps a stretch of the window across the strip; the map follows it.
  const latest = useRef({ now, from, span, range });
  latest.current = { now, from, span, range };
  useEffect(() => {
    if (!playing) return;
    const start = latest.current;
    const wide = start.range && start.range.to - start.range.from < start.span * 0.6 ? start.range.to - start.range.from : start.span / 8;
    const resume = start.range !== null && start.now - start.range.to > start.span * 0.02;
    let end = resume && start.range ? start.range.to : start.from + wide;
    setRange({ from: end - wide, to: end });
    const timer = setInterval(() => {
      const { now: at, span: length } = latest.current;
      end += length / (SWEEP_MS / FRAME_MS);
      if (end >= at) {
        setRange({ from: at - wide, to: at });
        setPlaying(false);
        return;
      }
      setRange({ from: end - wide, to: end });
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [playing, setRange]);

  // Never closer than ~64 px, whatever the window and the panel are.
  const step = [1, 3, 6, 12, 24].find((h) => ((h * HOUR) / (to - from)) * width >= 64) ?? 24;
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

  const UP = split ? 22 : 58;
  const DOWN = split ? 5 : 13;
  const ROW = UP + DOWN + (split ? 7 : 4);
  const lines = split ? rows.areas : [{ area: null, list: reports, bins: rows.all }];
  const height = lines.length * ROW;
  const everything = lines.flatMap((l) => l.bins);
  const peak = Math.max(3, ...everything.map((b) => eventsIn(b.tally)));
  const newsPeak = Math.max(6, ...everything.map((b) => b.tally.news));

  const under = (clientX: number, clientY: number) => {
    const box = plotRef.current?.getBoundingClientRect();
    if (!box) return null;
    const line = lines[Math.min(lines.length - 1, Math.max(0, Math.floor((clientY - box.top) / ROW)))];
    const at = timeAt(clientX);
    const bin = line.bins.find((b) => at >= b.from && at <= b.to);
    return bin ? { bin, area: line.area?.id ?? null } : null;
  };

  const nudge = (edge: 'from' | 'to', by: number) => {
    if (!range) return;
    const next = { ...range, [edge]: range[edge] + by };
    if (next.to - next.from < HOUR / 2 || next.from < from || next.to > now + 60_000) return;
    setRange(next);
  };
  const clear = () => {
    setPlaying(false);
    setRange(null);
  };

  const top = hover ? [...hover.bin.reports].sort((a, b) => b.level - a.level || b.at - a.at)[0] : undefined;
  const text = (t: number) => formatMoment(new Date(t).toISOString(), now);

  return (
    <section className="strip" data-obstacle data-split={split} aria-label="Zaman şeridi">
      <header className="strip-head">
        <button
          type="button"
          className="strip-play"
          aria-label={playing ? 'Oynatmayı durdur' : 'Zamanı oynat'}
          title={playing ? 'Durdur' : 'Zamanı haritada oynat'}
          disabled={reports.length === 0}
          onClick={() => setPlaying((v) => !v)}
        >
          {playing ? <Pause size={16} strokeWidth={2.25} /> : <Play size={16} strokeWidth={2.25} fill="currentColor" />}
        </button>
        <p className="strip-state" role="status">
          {failed && events.length === 0 ? (
            'Olaylar alınamadı'
          ) : range ? (
            <>
              <b>
                {text(range.from)} – {text(range.to)}
              </b>{' '}
              {marked ? countText(marked) : ''}
            </>
          ) : !loaded && reports.length === 0 ? (
            'Olaylar okunuyor…'
          ) : reports.length === 0 ? (
            <>{filtered ? 'Süzgece uyan yok' : phone ? 'Haber yok' : 'Bu sürede haber yok'}</>
          ) : (
            <>
              <b>{phone ? `${eventsIn(total)} olay` : countText(total)}</b> <span className="strip-hint">Aralık seçmek için sürükleyin</span>
            </>
          )}
        </p>
        {range ? (
          <button type="button" className="strip-clear" onClick={clear}>
            <X size={14} strokeWidth={2.25} aria-hidden="true" />
            Temizle
          </button>
        ) : null}
        <button type="button" className="strip-split" aria-pressed={split} title="Bölgelere ayır" onClick={() => setSplit((v) => !v)}>
          <Rows3 size={16} strokeWidth={2} aria-hidden="true" />
          <span className="sr-only">Bölgelere ayır</span>
        </button>
        <div className="strip-window" role="group" aria-label="Şeridin uzunluğu">
          {EVENT_WINDOWS.map((h) => (
            <button
              key={h}
              type="button"
              aria-pressed={windowHours === h}
              onClick={() => {
                setPlaying(false);
                setWindow(h);
              }}
            >
              {WINDOW_LABEL[h]}
            </button>
          ))}
        </div>
      </header>

      <div className="strip-body">
        {split ? (
          <ul className="strip-lanes">
            {rows.areas.map(({ area, list }) => (
              <li key={area.id} style={{ height: ROW }}>
                {area.bounds ? (
                  <button type="button" title={`Haritayı ${area.name} üzerine getir`} onClick={() => area.bounds && useMapStore.getState().goTo({ kind: 'bounds', bounds: area.bounds })}>
                    {area.name}
                  </button>
                ) : (
                  <span>{area.name}</span>
                )}
                <b>{list.length}</b>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="strip-plot">
          <div
            ref={plotRef}
            className="strip-surface"
            style={{ height }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              setPlaying(false);
              pressed.current = { x: e.clientX, at: timeAt(e.clientX) };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!pressed.current) {
                setHover(under(e.clientX, e.clientY));
                return;
              }
              if (Math.abs(e.clientX - pressed.current.x) < 5) return;
              const at = timeAt(e.clientX);
              setHover(null);
              setDrag({ from: Math.min(at, pressed.current.at), to: Math.max(at, pressed.current.at) });
            }}
            onPointerUp={(e) => {
              if (drag) setRange(drag);
              else if (pressed.current) {
                const hit = under(e.clientX, e.clientY);
                const event = hit && [...hit.bin.reports].filter((r) => r.eventId !== null).sort((a, b) => b.level - a.level || b.at - a.at)[0];
                if (hit && hit.bin.reports.length > 0) {
                  setRange({ from: hit.bin.from, to: Math.min(now, hit.bin.to) });
                  if (event) {
                    if (window.matchMedia('(min-width: 860px)').matches) useOverlayStore.getState().setDeskTab('events');
                    select(event.eventId);
                  }
                } else clear();
              }
              pressed.current = null;
              setDrag(null);
            }}
            onPointerCancel={() => {
              pressed.current = null;
              setDrag(null);
            }}
            onPointerLeave={() => setHover(null)}
          >
            {width > 0 ? (
              <svg width={width} height={height} role="img" aria-label={`${WINDOW_LABEL[windowHours]} içinde ${countText(total)}. ${rows.areas.map((l) => `${l.area.name} ${l.list.length}`).join(', ')}`}>
                <defs>
                  <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <path d="M0 0V4" className="hatch-line" />
                  </pattern>
                  <pattern id="dots" width="3.2" height="3.2" patternUnits="userSpaceOnUse">
                    <circle cx="1.1" cy="1.1" r="0.95" className="dots-dot" />
                  </pattern>
                </defs>
                {shown ? <rect className="strip-range" x={x(shown.from)} y={0} width={Math.max(1, x(shown.to) - x(shown.from))} height={height} /> : null}
                {hours.map((t) => (isMidnight(t) ? <line key={t} className="strip-day" x1={x(t)} x2={x(t)} y1={0} y2={height} /> : null))}
                {hover ? <rect className="strip-cross" x={x(hover.bin.from)} y={0} width={x(hover.bin.to) - x(hover.bin.from)} height={height} /> : null}
                {lines.map((line, i) => (
                  <g key={line.area?.id ?? 'all'} transform={`translate(0 ${i * ROW})`}>
                    <line className="strip-base" x1={0} x2={x(now)} y1={UP + (split ? 4 : 1)} y2={UP + (split ? 4 : 1)} />
                    <Bars bins={line.bins} x={x} base={UP + (split ? 3 : 0)} up={UP - 2} down={DOWN} peak={peak} newsPeak={newsPeak} shown={shown} />
                  </g>
                ))}
                {lastLook !== null && lastLook > from && now - lastLook > HOUR / 4 ? <line className="strip-look" x1={x(lastLook)} x2={x(lastLook)} y1={0} y2={height} /> : null}
                {shown ? (
                  <>
                    <line className="strip-edge" x1={x(shown.from)} x2={x(shown.from)} y1={0} y2={height} />
                    <line className="strip-edge" x1={x(shown.to)} x2={x(shown.to)} y1={0} y2={height} />
                  </>
                ) : null}
                <line className="strip-now" x1={x(now)} x2={x(now)} y1={-4} y2={height} />
                <circle className="strip-now-head" cx={x(now)} cy={-4} r={3.5} />
              </svg>
            ) : null}

            {range && !drag && width > 0
              ? (['from', 'to'] as const).map((edge) => (
                  <span
                    key={edge}
                    className="strip-handle"
                    style={{ transform: `translateX(${x(range[edge])}px)` }}
                    role="slider"
                    tabIndex={0}
                    aria-label={edge === 'from' ? 'Aralığın başı' : 'Aralığın sonu'}
                    aria-valuemin={Math.round(from / 60_000)}
                    aria-valuemax={Math.round(now / 60_000)}
                    aria-valuenow={Math.round(range[edge] / 60_000)}
                    aria-valuetext={text(range[edge])}
                    onKeyDown={(e) => {
                      const by = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
                      if (!by) return;
                      e.preventDefault();
                      nudge(edge, by * (e.shiftKey ? 6 : 1) * HOUR);
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setPlaying(false);
                      // Dragging an edge is dragging a new range from the other one.
                      pressed.current = { x: -1000, at: edge === 'from' ? range.to : range.from };
                      plotRef.current?.setPointerCapture(e.pointerId);
                    }}
                  />
                ))
              : null}

            {hover ? (
              <div className="strip-tip" data-side={x(hover.bin.from) > width / 2 ? 'left' : 'right'} style={{ transform: `translateX(${x((hover.bin.from + hover.bin.to) / 2)}px)` }}>
                <p>
                  <b>
                    {text(hover.bin.from)} – {formatClock(Math.min(now, hover.bin.to))}
                  </b>
                  {hover.area ? ` ${AREAS.find((a) => a.id === hover.area)?.name}` : ''}
                </p>
                <p>{hover.bin.reports.length === 0 ? 'Haber düşmedi' : countText(hover.bin.tally)}</p>
                {top ? (
                  <p className="strip-tip-top" lang={top.summary ? undefined : 'en'}>
                    {top.summary ?? top.title}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="strip-axis" aria-hidden="true">
            {hours.map((t) => (
              <span key={t} style={{ left: x(t) }} data-day={isMidnight(t)} hidden={x(now) - x(t) < 92 || x(t) < 16}>
                {isMidnight(t) ? formatDayMonth(t) : formatClock(t)}
              </span>
            ))}
            <span className="strip-axis-now" title="İstanbul saati" style={{ left: x(now) }}>
              şimdi {formatClock(now)}
            </span>
          </div>
        </div>
      </div>

      <footer className="strip-foot">
        <div className="strip-presets" role="group" aria-label="Aralık işaretle">
          {PRESETS.filter((h) => h < windowHours).map((h) => (
            <button key={h} type="button" aria-pressed={sameRange(range, h, now)} onClick={() => (sameRange(range, h, now) ? clear() : (setPlaying(false), setRange({ from: now - h * HOUR, to: now })))}>
              Son {h} sa
            </button>
          ))}
        </div>
        <ul className="strip-key" aria-hidden="true">
          <li data-part="grave">çok ağır</li>
          <li data-part="critical">kritik</li>
          <li data-part="event">olay</li>
          <li data-part="news">öteki haber</li>
          {lastLook !== null && lastLook > from ? <li data-part="look">son bakışınız</li> : null}
        </ul>
      </footer>
    </section>
  );
}

export default TimelinePanel;
