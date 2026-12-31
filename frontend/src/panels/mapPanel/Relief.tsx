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

/** The project's own shaded relief, drawn for each theme, with borders above it. */
export function Relief({ theme, lines, lit }: { theme: Theme; lines: Lines | null; lit: Array<string | null | undefined> }) {
  const map = useMap();
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);

  useEffect(() => {
    const small = window.matchMedia?.(PHONE).matches ? '-kucuk' : '';
    const image = L.imageOverlay(`/harita/${theme === 'dark' ? 'gece' : 'gunduz'}${small}.webp`, RELIEF_BOUNDS, { className: 'relief', alt: '', zIndex: 1 }).addTo(map);
    return () => {
      image.remove();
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
