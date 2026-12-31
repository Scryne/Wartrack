import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import type { Place, Report } from '../../lib/places';
import { useMapStore } from '../../stores/useMapStore';
import type { Theme } from '../../stores/useThemeStore';
import { LENS_IMAGE, LEVANT } from './geography';
import { paintCores } from './PlaceLayer';
import { place, type Stand } from './placement';
import { PlaceMarks } from './PlaceMarks';
import { light, linesMarkup, type Lines } from './Relief';

const merc = (lat: number) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
const WIDTH = 292;
const K = WIDTH / (LEVANT[1][1] - LEVANT[0][1]);
const TOP = merc(LEVANT[1][0]);
const FULL = Math.round((TOP - merc(LEVANT[0][0])) * K);

const project = (lat: number, lng: number): [number, number] => [(lng - LEVANT[0][1]) * K, (TOP - merc(lat)) * K];

interface Props {
  places: Place[];
  theme: Theme;
  lines: Lines | null;
  hot: string | null;
  ranged: boolean;
  inView: (r: Report) => boolean;
  alphaOf: (r: Report) => number;
  selected: string | null;
  watched: Set<string>;
  saved: Set<string>;
  onOpen: (stand: Stand) => void;
  onHover: (stand: Stand | null) => void;
}

/**
 * An inset map. On the regional view Beirut and Gaza are forty pixels apart and
 * hold half of all reports; here the same coast is three times larger.
 */
export function LevantLens({ places, theme, lines, hot, ranged, inView, alphaOf, ...marks }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [height, setHeight] = useState(FULL);
  const lit = useMapStore((s) => s.litCountry);

  // As tall as the space above the situation card, never taller than the map it shows.
  useEffect(() => {
    const card = document.querySelector('.situation');
    if (!card || !ref.current) return;
    const fit = () => setHeight(Math.max(260, Math.min(FULL, card.getBoundingClientRect().top - (ref.current?.getBoundingClientRect().top ?? 0) - 14)));
    const observer = new ResizeObserver(fit);
    observer.observe(card);
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);

  const placement = useMemo(
    () =>
      place({
        project,
        k: K,
        width: WIDTH,
        height,
        places,
        obstacles: [[0, 0, 128, 34], [WIDTH - 40, 0, WIDTH, 40]],
        selected: null,
        inView,
        alphaOf,
        scale: 0.92,
        limit: 92,
        lettering: true,
        compact: true
      }),
    [places, height, inView, alphaOf]
  );

  useLayoutEffect(() => {
    const node = canvasRef.current;
    const ctx = node?.getContext('2d');
    if (!node || !ctx) return;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    node.width = Math.round(WIDTH * ratio);
    node.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintCores(ctx, placement, theme, hot, null);
  }, [placement, theme, hot, height]);

  const markup = useMemo(() => (lines ? linesMarkup(lines) : ''), [lines]);
  useEffect(() => light(svgRef.current, [lit]), [lit, markup]);

  const [imgX, imgY] = project(LENS_IMAGE[1][0], LENS_IMAGE[0][1]);
  const [imgX1, imgY1] = project(LENS_IMAGE[0][0], LENS_IMAGE[1][1]);
  const count = places.reduce((n, p) => n + p.reports.filter(inView).length, 0);

  return (
    <section ref={ref} className="lens" data-obstacle aria-label={`Levant yakın görünüm, ${count} haber`} style={{ width: WIDTH, height }}>
      <img src={`/harita/levant-${theme === 'dark' ? 'gece' : 'gunduz'}.webp`} alt="" draggable={false} style={{ left: imgX, top: imgY, width: imgX1 - imgX, height: imgY1 - imgY }} />
      <svg ref={svgRef} aria-hidden="true" viewBox={`${LEVANT[0][1]} ${-TOP} ${WIDTH / K} ${height / K}`} dangerouslySetInnerHTML={{ __html: markup }} />
      <canvas ref={canvasRef} aria-hidden="true" />
      <PlaceMarks labels={placement.labels} {...marks} />
      <p className="lens-title">
        Levant {count > 0 ? <b>{count}</b> : null}
        {ranged ? <span className="sr-only"> seçili aralıkta</span> : null}
      </p>
      <button type="button" className="icon-btn lens-open" aria-label="Haritayı Levant’a yakınlaştır" title="Haritayı buraya yakınlaştır" onClick={() => useMapStore.getState().goTo({ kind: 'bounds', bounds: LEVANT })}>
        <Maximize2 size={15} strokeWidth={2} />
      </button>
    </section>
  );
}
