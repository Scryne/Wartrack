import { useEffect, useState } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import { PHONE } from '../../hooks/useMediaQuery';
import type { Theme } from '../../stores/useThemeStore';
import { OUTLINE, RELIEF_BOUNDS } from './geography';

export interface Lines {
  kutu: [number, number, number, number];
  ulke: Record<string, string>;
  sinir: string;
  tartisma: string;
  nehir: string;
  gol: string;
}

let request: Promise<Lines> | null = null;

/** Borders and rivers; the relief stands without them if they fail to load. */
export function useLines(): Lines | null {
  const [lines, setLines] = useState<Lines | null>(null);
  useEffect(() => {
    let current = true;
    request ??= fetch('/harita/cizim.json').then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<Lines>;
    });
    request.then((l) => current && setLines(l)).catch(() => {
      request = null;
    });
    return () => {
      current = false;
    };
  }, []);
  return lines;
}

export function linesMarkup(lines: Lines): string {
  const land = Object.entries(lines.ulke).map(([id, d]) => `<path class="ln-land" data-land="${id}" d="${d}"/>`).join('');
  return `${land}<path class="ln-lake" d="${lines.gol}"/><path class="ln-river" d="${lines.nehir}"/><path class="ln-border" d="${lines.sinir}"/><path class="ln-border ln-disputed" d="${lines.tartisma}"/>`;
}

/** Marks the countries whose reports name nothing closer than the country. */
export function light(root: Element | null, names: Array<string | null | undefined>): void {
  const ids = new Set(names.map((n) => (n ? OUTLINE[n] : undefined)));
  root?.querySelectorAll<SVGPathElement>('[data-land]').forEach((path) => path.toggleAttribute('data-lit', ids.has(path.dataset.land)));
}

/** The same relief at three widths, lightest first. */
const STEPS = [
  { width: 1800, suffix: '-on' },
  { width: 2600, suffix: '-kucuk' },
  { width: 5270, suffix: '' }
];

/** The first image wide enough for the size the relief has on screen. */
export function reliefStep(width: number, ratio: number, count = STEPS.length): number {
  const index = STEPS.findIndex((s) => s.width >= width * ratio * 0.95);
  return Math.min(count - 1, index < 0 ? STEPS.length - 1 : index);
}

/** The project's own shaded relief, drawn for each theme, with borders above it. */
export function Relief({ theme, lines, lit }: { theme: Theme; lines: Lines | null; lit: Array<string | null | undefined> }) {
  const map = useMap();
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);

  useEffect(() => {
    const name = `/harita/${theme === 'dark' ? 'gece' : 'gunduz'}`;
    const steps = STEPS.slice(0, window.matchMedia?.(PHONE).matches ? 2 : 3);
    const options = { className: 'relief', alt: '', zIndex: 1 };
    // The lightest one stands at once (index.html preloads it); a sharper one replaces it when the zoom shows the difference.
    let shown = L.imageOverlay(`${name}${steps[0].suffix}.webp`, RELIEF_BOUNDS, options).addTo(map);
    let step = 0;
    let gone = false;
    const sharpen = () => {
      const needed = reliefStep(map.latLngToLayerPoint([0, RELIEF_BOUNDS[1][1]]).x - map.latLngToLayerPoint([0, RELIEF_BOUNDS[0][1]]).x, window.devicePixelRatio || 1, steps.length);
      if (needed <= step) return;
      step = needed;
      const image = new Image();
      image.alt = '';
      image.src = `${name}${steps[needed].suffix}.webp`;
      image
        .decode()
        .then(() => {
          if (gone || step !== needed) return;
          const old = shown;
          // Leaflet takes the element itself, already decoded; its types only know the address.
          shown = L.imageOverlay(image as unknown as string, RELIEF_BOUNDS, options).addTo(map);
          old.remove();
        })
        // Without the sharper relief the lighter one stays: softer, still a map.
        .catch(() => undefined);
    };
    map.on('zoomend', sharpen);
    // The camera takes its place in this same commit; measure after it.
    const wait = requestAnimationFrame(sharpen);
    return () => {
      gone = true;
      cancelAnimationFrame(wait);
      map.off('zoomend', sharpen);
      shown.remove();
    };
  }, [map, theme]);

  useEffect(() => {
    if (!lines) return;
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    node.setAttribute('viewBox', lines.kutu.join(' '));
    node.setAttribute('preserveAspectRatio', 'none');
    node.setAttribute('aria-hidden', 'true');
    node.innerHTML = linesMarkup(lines);
    const overlay = L.svgOverlay(node, RELIEF_BOUNDS, { className: 'lines', zIndex: 2 }).addTo(map);
    setSvg(node);
    return () => {
      overlay.remove();
      setSvg(null);
    };
  }, [map, lines]);

  const names = lit.join('|');
  useEffect(() => light(svg, names.split('|')), [svg, names]);
  return null;
}
