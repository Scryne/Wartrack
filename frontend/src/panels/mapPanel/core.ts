import type { ThreatLevel } from '../../lib/threat';

/**
 * The mark of this map: a drill core. Every report at a place is one slab, the
 * oldest at the bottom, so the height is how much was reported and the profile
 * is how it went. Severity changes a slab's width, thickness and bands as well
 * as its colour, so a core reads the same without colour.
 */
interface Spec {
  /** Half width and thickness in CSS pixels at scale 1. */
  r: number;
  h: number;
  bands: number;
}

export const SLAB: Record<ThreatLevel, Spec> = {
  1: { r: 7.5, h: 4, bands: 0 },
  2: { r: 7.5, h: 4, bands: 0 },
  3: { r: 9, h: 6.5, bands: 0 },
  4: { r: 11.5, h: 9.5, bands: 1 },
  5: { r: 14, h: 13, bands: 2 }
};

export type Tones = Record<'news' | 'event' | 'critical' | 'grave', [side: string, top: string, edge: string]>;

export const TONES: Record<'light' | 'dark', Tones> = {
  light: {
    news: ['#4c6873', '#7d97a1', '#273e48'],
    event: ['#cc8b12', '#e3b04c', '#754f05'],
    critical: ['#c44a14', '#df7440', '#692404'],
    grave: ['#8e0e29', '#b5344e', '#450312']
  },
  dark: {
    news: ['#7593a0', '#a5bfc9', '#304c57'],
    event: ['#dc9f2c', '#f2c76c', '#7d5607'],
    critical: ['#de6430', '#f5936a', '#7c2e0d'],
    grave: ['#c62c4a', '#e8667f', '#650b20']
  }
};

export const toneOf = (level: ThreatLevel): keyof Tones => (level >= 5 ? 'grave' : level === 4 ? 'critical' : level === 3 ? 'event' : 'news');

const TILT = 0.3;
const GAP = 1;

export interface Slab {
  key: string;
  level: ThreatLevel;
  /** 1 is in view, lower is outside the marked time or filter. */
  alpha: number;
}

export interface CoreShape {
  /** Slabs from the bottom up, one list per column. */
  columns: Slab[][];
  scale: number;
  squeeze: number;
  width: number;
  height: number;
}

/**
 * Fits any number of slabs under `limit` pixels: first they get thinner, down
 * to half; after that the core is split, older part to the left.
 */
export function shapeCore(slabs: Slab[], scale: number, limit: number): CoreShape {
  const tall = (list: Slab[]) => list.reduce((sum, s) => sum + (SLAB[s.level].h + GAP) * scale, 0);
  const count = Math.min(5, Math.max(1, Math.ceil((tall(slabs) * 0.5) / limit)));
  const per = Math.ceil(slabs.length / count);
  const columns = Array.from({ length: count }, (_, i) => slabs.slice(i * per, (i + 1) * per)).filter((c) => c.length > 0);
  const highest = Math.max(0, ...columns.map(tall));
  const squeeze = Math.min(1, limit / Math.max(1, highest));
  const step = columnStep(columns, scale);
  const half = Math.max(SLAB[1].r, ...slabs.map((s) => SLAB[s.level].r)) * scale;
  return { columns, scale, squeeze, width: step * (columns.length - 1) + half * 2, height: highest * squeeze + half * TILT };
}

function columnStep(columns: Slab[][], scale: number): number {
  const half = Math.max(SLAB[1].r, ...columns.flat().map((s) => SLAB[s.level].r));
  return half * 2 * scale + 2;
}

export interface SlabBox {
  key: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface CoreStyle {
  tones: Tones;
  /** Sunlight on relief comes from the north-west; so do the shadows here. */
  shadow: string;
  base: string;
  ink: string;
  approximate: boolean;
  hot: string | null;
}

/** Shadows first for every core on the map, so none falls on a neighbour. */
export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, shape: CoreShape, color: string): void {
  const length = shape.height * 0.62 + 5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  for (const [grow, alpha] of [[1, 0.12], [0.8, 0.14], [0.55, 0.18]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = Math.max(4, (shape.width - 2) * grow * 0.8);
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 1);
    ctx.lineTo(x + length * grow, y + length * 0.3 * grow + 1);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCore(ctx: CanvasRenderingContext2D, x: number, y: number, shape: CoreShape, style: CoreStyle): SlabBox[] {
  const boxes: SlabBox[] = [];
  const { scale, squeeze, columns } = shape;
  const step = columnStep(columns, scale);
  const x0 = x - (step * (columns.length - 1)) / 2;

  ctx.save();
  const rx = shape.width / 2 + (style.approximate ? 9 : 2.5) * Math.min(1.4, scale);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, rx * TILT + 1, 0, 0, Math.PI * 2);
  ctx.globalAlpha = style.approximate ? 0.5 : 0.92;
  ctx.fillStyle = style.base;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = style.ink;
  ctx.lineWidth = 1.25;
  if (style.approximate) ctx.setLineDash([3, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  columns.forEach((column, i) => {
    const cx = x0 + i * step;
    let bottom = y;
    for (const slab of column) {
      const spec = SLAB[slab.level];
      const r = spec.r * scale;
      const h = Math.max(1.4, spec.h * scale * squeeze);
      const gap = GAP * Math.min(1, scale) * (squeeze < 0.7 ? 0.5 : 1);
      const hot = slab.key === style.hot;
      drawSlab(ctx, cx, bottom, r, h, style.tones[toneOf(slab.level)], squeeze < 0.6 ? 0 : spec.bands, slab.alpha, hot ? style.ink : null);
      boxes.push({ key: slab.key, x0: cx - r, x1: cx + r, y0: bottom - h - r * TILT, y1: bottom + r * TILT * 0.4 });
      bottom -= h + gap;
    }
  });
  ctx.restore();
  return boxes;
}

function drawSlab(ctx: CanvasRenderingContext2D, x: number, bottom: number, r: number, h: number, [side, top, edge]: [string, string, string], bands: number, alpha: number, outline: string | null): void {
  const ry = r * TILT;
  const roof = bottom - h;
  ctx.globalAlpha = alpha;

  const body = new Path2D();
  body.moveTo(x - r, roof);
  body.lineTo(x - r, bottom);
  body.ellipse(x, bottom, r, ry, 0, Math.PI, 0, true);
  body.lineTo(x + r, roof);
  body.ellipse(x, roof, r, ry, 0, 0, Math.PI, true);
  body.closePath();

  // A cylinder lit from the upper left: one soft crest, a dark right flank.
  const light = ctx.createLinearGradient(x - r, 0, x + r, 0);
  light.addColorStop(0, side);
  light.addColorStop(0.28, top);
  light.addColorStop(0.55, side);
  light.addColorStop(1, edge);
  ctx.fillStyle = light;
  ctx.fill(body);

  if (bands > 0) {
    // Scored into the slab, dark: a white ring here read as a buoy.
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(1.2, h * 0.14);
    for (let i = 1; i <= bands; i++) {
      ctx.beginPath();
      ctx.ellipse(x, roof + (h * i) / (bands + 1), r, ry, 0, Math.PI, 0, true);
      ctx.stroke();
    }
  }

  ctx.beginPath();
  ctx.ellipse(x, roof, r, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = top;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.globalAlpha = alpha * 0.55;
  ctx.lineWidth = 0.75;
  ctx.stroke();

  if (outline) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.stroke(body);
    ctx.stroke();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.stroke(body);
    ctx.beginPath();
    ctx.ellipse(x, roof, r, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
