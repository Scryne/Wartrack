import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useReports } from '../../hooks/useReports';
import { STREET_ZOOM } from '../../lib/basemap';
import type { Place, Report } from '../../lib/places';
import { SEVERITY_LABEL } from '../../lib/threat';
import { formatDayMonth, formatMoment, istanbulMidnights } from '../../lib/time';
import { useBookmarkStore } from '../../stores/useBookmarkStore';
import { useDrawStore } from '../../stores/useDrawStore';
import { useEventStore } from '../../stores/useEventStore';
import { useMapStore } from '../../stores/useMapStore';
import { useThemeStore, type Theme } from '../../stores/useThemeStore';
import { useWatchlistStore } from '../../stores/useWatchlistStore';
import { drawCore, drawShadow, TONES, type SlabBox } from './core';
import { inLevant, LEVANT } from './geography';
import { LevantLens } from './LevantLens';
import { forgetWidths, FONT, place, type Box, type Placement, type Stand } from './placement';
import { PlaceMarks } from './PlaceMarks';
import type { Lines } from './Relief';

/** Room around the canvas so that a drag does not run off its edge. */
const BLEED = 220;
/** Below this many pixels per degree the Levant cannot be told apart. */
const LENS_K = 58;

export const INK: Record<Theme, { ink: string; base: string; shadow: string; halo: string; text: string }> = {
  light: { ink: '#123646', base: '#fbfcfa', shadow: '#241b14', halo: '#efe9d8', text: '#3c342d' },
  dark: { ink: '#dce8ea', base: '#1c2f37', shadow: '#000000', halo: '#0a171d', text: '#c9d3d0' }
};

/** Panels over the map: names keep out from under them. */
function obstacles(map: L.Map): Box[] {
  const frame = map.getContainer().getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>('[data-obstacle]')].flatMap((el) => {
    const r = el.getBoundingClientRect();
    return r.width === 0 ? [] : [[r.left - frame.left - 8, r.top - frame.top - 8, r.right - frame.left + 8, r.bottom - frame.top + 8] as Box];
  });
}

export function paintCores(ctx: CanvasRenderingContext2D, placement: Placement, theme: Theme, hot: string | null, selected: string | null): Array<SlabBox & { stand: Stand }> {
  const ink = INK[theme];
  for (const [x, y] of placement.dots) {
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = ink.text;
    ctx.fill();
    ctx.strokeStyle = ink.halo;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  for (const { x, y, shape } of placement.cores) drawShadow(ctx, x, y, shape, ink.shadow);
  const boxes: Array<SlabBox & { stand: Stand }> = [];
  for (const { stand, x, y, shape } of placement.cores) {
    const drawn = drawCore(ctx, x, y, shape, { tones: TONES[theme], shadow: ink.shadow, base: ink.base, ink: ink.ink, approximate: stand.precision === 'area', hot });
    boxes.push(...drawn.map((b) => ({ ...b, stand })));
    if (stand.key === selected && shape.columns.length === 1) dayMarks(ctx, stand, drawn, x + shape.width / 2, ink);
  }
  return boxes;
}

/** On the open core: where each day begins, like depths on a drill log. */
function dayMarks(ctx: CanvasRenderingContext2D, stand: Stand, boxes: SlabBox[], right: number, ink: (typeof INK)[Theme]): void {
  const days = istanbulMidnights(stand.reports[0].at, Date.now());
  ctx.font = FONT.city;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  let last = Infinity;
  for (const day of days) {
    const index = stand.reports.findIndex((r) => r.at >= day);
    const box = boxes[index];
    if (index < 1 || !box || last - box.y1 < 16) continue;
    last = box.y1;
    ctx.strokeStyle = ink.ink;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(right + 4, box.y1);
    ctx.lineTo(right + 18, box.y1);
    ctx.stroke();
    ctx.strokeStyle = ink.halo;
    ctx.lineWidth = 4;
    ctx.strokeText(formatDayMonth(day), right + 23, box.y1);
    ctx.fillStyle = ink.ink;
    ctx.fillText(formatDayMonth(day), right + 23, box.y1);
  }
}

const keyOf = (reports: Report[], articleId: number | null, eventId: number | null): string | null =>
  reports.find((r) => (articleId !== null && r.articleId === articleId) || (eventId !== null && r.eventId === eventId))?.key ?? null;

export function PlaceLayer({ lines }: { lines: Lines | null }) {
  const map = useMap();
  const theme = useThemeStore((s) => s.theme);
  const { now, reports, places, range, inRange } = useReports();
  const { place: selected, hoveredArticleId, hoveredLegendKey, openPlace, goTo, setLitCountry, setTaken } = useMapStore();
  const selectedEvent = useEventStore((s) => s.selectedId);
  const savedIds = useBookmarkStore((s) => s.ids);
  const keywords = useWatchlistStore((s) => s.keywords);
  const roomy = useMediaQuery('(min-width: 1180px) and (min-height: 760px)');
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [camera, setCamera] = useState(0);
  const [tip, setTip] = useState<{ x: number; y: number; report: Report } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxes = useRef<Array<SlabBox & { stand: Stand }>>([]);

  // Lives in its own pane: Leaflet then carries it along while dragging.
  useEffect(() => {
    const pane = map.getPane('places') ?? map.createPane('places');
    const node = document.createElement('div');
    node.className = 'marks leaflet-zoom-animated';
    pane.appendChild(node);
    L.DomEvent.disableClickPropagation(node);
    setRoot(node);

    let corner = map.containerPointToLatLng([0, 0]);
    let frame = 0;
    const settle = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        corner = map.containerPointToLatLng([0, 0]);
        L.DomUtil.setPosition(node, map.containerPointToLayerPoint([0, 0]));
        setCamera((n) => n + 1);
      });
    };
    const onZoomAnim = (e: L.ZoomAnimEvent) => {
      const internal = map as L.Map & { _latLngToNewLayerPoint(at: L.LatLng, zoom: number, center: L.LatLng): L.Point };
      L.DomUtil.setTransform(node, internal._latLngToNewLayerPoint(corner, e.zoom, e.center), map.getZoomScale(e.zoom));
      setTip(null);
    };
    map.on('zoom viewreset moveend resize', settle);
    map.on('zoomanim', onZoomAnim);
    void document.fonts?.ready.then(() => {
      forgetWidths();
      settle();
    });
    // Panels change size without the map moving.
    const observer = new ResizeObserver(settle);
    const watchPanels = () => document.querySelectorAll('[data-obstacle]').forEach((el) => observer.observe(el));
    watchPanels();
    // The Levant lens, the live stream and the map hint come and go: a name placed
    // before one of them opened would be left half under it.
    const comings = new MutationObserver(() => {
      watchPanels();
      settle();
    });
    for (let el = map.getContainer().parentElement, n = 0; el && n < 2; el = el.parentElement, n += 1) comings.observe(el, { childList: true });
    settle();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      comings.disconnect();
      map.off('zoom viewreset moveend resize', settle);
      map.off('zoomanim', onZoomAnim);
      node.remove();
    };
  }, [map]);

  // An event picked in the list is lit where it stands; the map only moves when that is off screen.
  const latest = useRef(reports);
  latest.current = reports;
  useEffect(() => {
    const report = selectedEvent === null ? undefined : latest.current.find((r) => r.eventId === selectedEvent);
    if (!report || report.lat === null || report.lng === null) return;
    const at = map.latLngToContainerPoint([report.lat, report.lng]);
    const covered = obstacles(map).some(([x0, y0, x1, y1]) => at.x > x0 && at.x < x1 && at.y > y0 && at.y < y1);
    const { x: width, y: height } = map.getSize();
    if (covered || at.x < 0 || at.y < 0 || at.x > width || at.y > height) goTo({ kind: 'point', lat: report.lat, lng: report.lng, eventId: selectedEvent ?? undefined, wide: report.precision === 'country' });
    // Only a new selection moves the camera, not the news arriving meanwhile.
  }, [map, goTo, selectedEvent]);

  const hot = useMemo(() => keyOf(reports, hoveredArticleId, selectedEvent), [reports, hoveredArticleId, selectedEvent]);
  const watched = useMemo(() => {
    const { matchArticle } = useWatchlistStore.getState();
    return new Set(keywords.length === 0 ? [] : reports.filter((r) => matchArticle({ title: r.title, description: '', aiSummary: r.summary } as never).length > 0).map((r) => r.key));
  }, [reports, keywords]);
  const saved = useMemo(() => new Set(reports.filter((r) => r.articleId !== null && savedIds.has(r.articleId)).map((r) => r.key)), [reports, savedIds]);

  const alphaOf = useCallback(
    (r: Report) => (inRange(r) ? (hoveredLegendKey && r.category !== hoveredLegendKey ? 0.2 : 1) : 0.13),
    [inRange, hoveredLegendKey]
  );

  const view = useMemo(() => {
    void camera;
    const size = map.getSize();
    const origin = map.latLngToContainerPoint([0, 0]);
    const k = map.latLngToContainerPoint([0, 1]).x - origin.x;
    const project = (lat: number, lng: number): [number, number] => {
      const p = map.latLngToContainerPoint([lat, lng]);
      return [p.x, p.y];
    };
    const [west, south] = project(LEVANT[0][0], LEVANT[0][1]);
    const [east, north] = project(LEVANT[1][0], LEVANT[1][1]);
    const tight = k < LENS_K;
    const onScreen = east > 0 && west < size.x && south > 0 && north < size.y;
    const lens = tight && roomy && onScreen && selected === null;
    return { size, k, project, tight, lens, frame: [west, north, east, south] as Box };
  }, [map, camera, roomy, selected]);

  const { main, levant } = useMemo(() => {
    if (!view.tight) return { main: places, levant: [] as Place[] };
    const inside = places.filter((p) => inLevant(p.lat, p.lng));
    const outside = places.filter((p) => !inLevant(p.lat, p.lng));
    if (view.lens) return { main: outside, levant: inside };
    // A country-wide report has no spot, so it never joins the group's stack.
    const wide = inside.filter((p) => p.precision === 'country');
    const placed = inside.filter((p) => p.precision !== 'country');
    if (placed.length < 2) return { main: places, levant: inside };
    // No room for the lens: the whole coast stands as one core and opens on a press.
    const group: Place = {
      key: 'levant',
      name: `Levant, ${placed.length} yer`,
      lat: 32.6,
      lng: 35.3,
      precision: 'place',
      area: 'levant',
      reports: placed.flatMap((p) => p.reports).sort((a, b) => a.at - b.at),
      level: placed.reduce((max, p) => (p.level > max ? p.level : max), placed[0].level)
    };
    return { main: [group, ...wide, ...outside], levant: inside };
  }, [places, view]);

  const phone = view.size.x < 700;
  // On the regional view a tall core at Tehran, four tenths down the map, would run up under the menu.
  const headroom = Math.round((view.size.y - 16) * 0.405) - 102;
  const limit = phone ? (view.k >= 30 ? 74 : Math.max(24, Math.min(50, headroom))) : 104;
  const placement = useMemo(() => {
    const blocked = obstacles(map);
    if (view.lens) blocked.push([view.frame[0] - 4, view.frame[1] - 4, view.frame[2] + 4, view.frame[3] + 4]);
    return place({
      project: view.project,
      k: view.k,
      width: view.size.x,
      // On a phone the source line and the console's rounded edge take the last pixels.
      height: view.size.y - (phone ? 38 : 0),
      places: main,
      obstacles: blocked,
      selected,
      inView: inRange,
      alphaOf,
      scale: phone ? 0.86 : Math.min(1.35, Math.max(1.12, view.k / 60)),
      limit,
      lettering: map.getZoom() < STREET_ZOOM,
      compact: phone
    });
  }, [map, view, main, selected, inRange, alphaOf, phone, limit]);
  useEffect(() => setTaken(placement.taken), [setTaken, placement]);

  useLayoutEffect(() => {
    const node = canvasRef.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx) return;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const width = view.size.x + BLEED * 2;
    const height = view.size.y + BLEED * 2;
    if (node.width !== Math.round(width * ratio) || node.height !== Math.round(height * ratio)) {
      node.width = Math.round(width * ratio);
      node.height = Math.round(height * ratio);
      node.style.width = `${width}px`;
      node.style.height = `${height}px`;
    }
    ctx.setTransform(ratio, 0, 0, ratio, BLEED * ratio, BLEED * ratio);
    ctx.clearRect(-BLEED, -BLEED, width, height);
    boxes.current = paintCores(ctx, placement, theme, hot, selected);
  }, [placement, theme, hot, selected, view, root]);

  const openStand = useCallback(
    (stand: Stand) => {
      setTip(null);
      if (stand.key === 'levant') goTo({ kind: 'bounds', bounds: LEVANT });
      else if (stand.places.length > 1) {
        const all = L.latLngBounds(stand.places.map((p) => [p.lat, p.lng] as [number, number])).pad(0.4);
        goTo({ kind: 'bounds', bounds: [[all.getSouth(), all.getWest()], [all.getNorth(), all.getEast()]] });
      } else openPlace(stand.key === selected ? null : stand.places[0]);
    },
    [goTo, openPlace, selected]
  );
  const hover = useCallback((stand: Stand | null) => setLitCountry(stand?.precision === 'country' ? stand.places[0].name : null), [setLitCountry]);

  // The cores are pixels, so pointing at one is worked out here.
  useEffect(() => {
    const busy = () => useMapStore.getState().placing || useDrawStore.getState().active;
    const under = (e: L.LeafletMouseEvent) => {
      const { x, y } = e.containerPoint;
      return [...boxes.current].reverse().find((b) => x >= b.x0 - 3 && x <= b.x1 + 3 && y >= b.y0 && y <= b.y1 + 2);
    };
    const onMove = (e: L.LeafletMouseEvent) => {
      const box = busy() ? undefined : under(e);
      map.getContainer().classList.toggle('is-over', Boolean(box));
      const report = box?.stand.reports.find((r) => r.key === box.key);
      setTip((old) => (box && report ? (old?.report === report ? old : { x: (box.x0 + box.x1) / 2, y: box.y0, report }) : null));
    };
    const onClick = (e: L.LeafletMouseEvent) => {
      if (busy()) return;
      const box = under(e);
      if (!box) return;
      if (box.stand.key !== selected) {
        openStand(box.stand);
        return;
      }
      document.getElementById(`rp-${box.key}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const articleId = box.stand.reports.find((r) => r.key === box.key)?.articleId ?? null;
      useMapStore.getState().setHoveredArticle(articleId);
    };
    const onOut = () => setTip(null);
    map.on('mousemove', onMove);
    map.on('click', onClick);
    map.on('mouseout dragstart', onOut);
    return () => {
      map.off('mousemove', onMove);
      map.off('click', onClick);
      map.off('mouseout dragstart', onOut);
    };
  }, [map, openStand, selected]);

  const marks = { selected, watched, saved, onOpen: openStand, onHover: hover };
  return (
    <>
      {root
        ? createPortal(
            <>
              <canvas ref={canvasRef} className="marks-canvas" style={{ left: -BLEED, top: -BLEED }} aria-hidden="true" />
              {view.lens ? <LensFrame frame={view.frame} /> : null}
              <PlaceMarks labels={placement.labels} {...marks} />
              {tip ? <SlabTip tip={tip} now={now} width={view.size.x} /> : null}
            </>,
            root
          )
        : null}
      {/* Beside the map, not in it: Leaflet's own layers would cover it. */}
      {view.lens && map.getContainer().parentElement
        ? createPortal(<LevantLens places={levant} theme={theme} lines={lines} hot={hot} inView={inRange} alphaOf={alphaOf} ranged={range !== null} {...marks} />, map.getContainer().parentElement as HTMLElement)
        : null}
    </>
  );
}

/** The part of the map the lens enlarges, tied to it by its two near corners. */
function LensFrame({ frame: [x0, y0, x1, y1] }: { frame: Box }) {
  const lens = document.querySelector('.lens')?.getBoundingClientRect();
  return (
    <svg className="lens-frame" aria-hidden="true">
      {lens ? <path className="lens-tie" d={`M${lens.right} ${lens.top + 18}L${x0} ${y0}M${lens.right} ${lens.bottom - 18}L${x0} ${y1}`} /> : null}
      <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={5} />
    </svg>
  );
}

export function SlabTip({ tip, now, width }: { tip: { x: number; y: number; report: Report }; now: number; width: number }) {
  const { report } = tip;
  const edge = document.querySelector('.map-tools')?.getBoundingClientRect().left ?? width;
  return (
    <div className="slab-tip" data-side={tip.x + 330 > edge ? 'left' : 'right'} style={{ left: tip.x, top: tip.y }}>
      <p>
        <span className="sev" data-level={report.level}>
          {SEVERITY_LABEL[report.level]}
        </span>{' '}
        {formatMoment(new Date(report.at).toISOString(), now)}, {report.source}
      </p>
      <p lang={report.summary ? undefined : 'en'}>{report.summary ?? report.title}</p>
    </div>
  );
}
