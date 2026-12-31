import { placeTitle, tally, type Place, type Report, type Tally } from '../../lib/places';
import { shapeCore, type CoreShape, type Slab } from './core';
import { CITIES, COUNTRIES, SEAS, SHORT_NAME } from './geography';

export type Box = [x0: number, y0: number, x1: number, y1: number];
export type Project = (lat: number, lng: number) => [number, number];

/** Several places too close to tell apart, standing as one core. */
export interface Stand {
  key: string;
  title: string;
  places: Place[];
  lat: number;
  lng: number;
  precision: Place['precision'];
  reports: Report[];
}

export interface PlacedCore {
  stand: Stand;
  x: number;
  y: number;
  shape: CoreShape;
}

export interface Label {
  key: string;
  kind: 'place' | 'country' | 'land' | 'sea' | 'city';
  text: string;
  x: number;
  y: number;
  stand?: Stand;
  count?: number;
  tally?: Tally;
  bar?: number;
}

export interface Placement {
  cores: PlacedCore[];
  labels: Label[];
  dots: Array<[number, number]>;
  /** Everything already standing on the map: panels, cores and names. */
  taken: Box[];
  /** Places on screen whose name found no room; the core is still drawn. */
  unnamed: number;
}

export interface PlacementInput {
  project: Project;
  /** Pixels per degree of longitude. */
  k: number;
  width: number;
  height: number;
  places: Place[];
  obstacles: Box[];
  /** Kept free of place names but not of map lettering. */
  selected: string | null;
  inView: (report: Report) => boolean;
  alphaOf: (report: Report) => number;
  scale: number;
  limit: number;
  /** Lettering of land, sea and cities without news. */
  lettering: boolean;
  compact?: boolean;
}

const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
let context: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();

/** Called when the web fonts arrive: everything measured before is wrong. */
export function forgetWidths(): void {
  widths.clear();
}

function measure(text: string, font: string, spacing = 0): number {
  const id = `${font}|${text}`;
  let width = widths.get(id);
  if (width === undefined) {
    context ??= canvas?.getContext('2d') ?? null;
    if (context) context.font = font;
    width = context?.measureText(text).width ?? text.length * 8;
    widths.set(id, width);
  }
  return width + text.length * spacing;
}

const FACE = '"Alegreya Sans"';
export const FONT = {
  place: `700 15px ${FACE}`,
  count: `500 15px ${FACE}`,
  land: `700 13.5px ${FACE}`,
  sea: 'italic 500 17px Alegreya',
  city: `500 14px ${FACE}`
};

const hits = (a: Box, b: Box): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

const MERGE = 21;

/** Merges point places whose cores would stand in each other. */
export function standsOf(places: Place[], project: Project, selected: string | null): Stand[] {
  const stands: Array<Stand & { at: [number, number] }> = [];
  for (const place of places) {
    const at = project(place.lat, place.lng);
    const near =
      place.precision === 'country' || place.key === selected
        ? undefined
        : stands.find((s) => s.precision !== 'country' && s.key !== selected && Math.hypot(s.at[0] - at[0], s.at[1] - at[1]) < MERGE);
    if (near) near.places.push(place);
    else stands.push({ key: place.key, title: '', places: [place], lat: place.lat, lng: place.lng, precision: place.precision, reports: place.reports, at });
  }
  return stands.map(({ at: _at, ...stand }) => {
    const [first, ...rest] = stand.places;
    if (rest.length === 0) return { ...stand, title: placeTitle(first) };
    return {
      ...stand,
      title: rest.length === 1 ? `${first.name}, ${rest[0].name}` : `${first.name} ve ${rest.length} yer`,
      reports: stand.places.flatMap((p) => p.reports).sort((a, b) => a.at - b.at)
    };
  });
}

const PLACE_SPOTS = (h: number, w: number): Array<[number, number]> => [
  [0, 17], [-w / 2 - 6, -6], [w / 2 + 6, -6], [-w / 2 - 6, -h / 2], [w / 2 + 6, -h / 2], [w / 2 + 6, 15], [-w / 2 - 6, 15], [0, -h - 16], [0, 40], [-w / 2 - 6, 38], [w / 2 + 6, 38]
];
const COUNTRY_SPOTS: Array<[number, number]> = [[0, 0], [0, 17], [0, -17], [0, 34], [0, -34], [24, -17], [24, 17], [-24, -17], [-24, 17], [-46, 0], [46, 0], [0, 66], [0, -66], [-60, 40], [60, 40], [-60, -40], [60, -40], [-100, 0], [100, 0], [-70, 66], [70, 66], [-70, -66], [70, -66], [0, 100], [0, -100]];
/** Degrees a name may move and still sit on its own land; wide countries have more room. */
const ROOM: Record<string, number> = { İran: 6, 'Suudi Arabistan': 6, Türkiye: 4.5, Mısır: 4, Irak: 3.2, Yemen: 3.2 };

/**
 * Names by priority: a name that finds no free spot is left out rather than
 * laid over another. Countries are lettered on their own land, so nothing on
 * the map needs a leader line.
 */
export function place(input: PlacementInput): Placement {
  const { project, k, width, height, selected, scale, limit, compact } = input;
  const boxes: Box[] = [...input.obstacles];
  const out: Placement = { cores: [], labels: [], dots: [], taken: boxes, unnamed: 0 };
  const near = (x: number, y: number, m = 60) => x > -m && y > -m && x < width + m && y < height + m * 3;

  const put = (x: number, y: number, w: number, h: number, spots: Array<[number, number]>, pad = 3, centred = false): [number, number] | null => {
    for (const [dx, dy] of spots) {
      const middle = centred || dx === 0;
      let left = middle ? x + dx - w / 2 : dx > 0 ? x + dx : x + dx - w;
      // Above or below its core a name may slide along the edge of the map, as long as it stays under it.
      if (middle && !centred && x > 0 && x < width) left = Math.max(5 + pad, Math.min(width - 5 - pad - w, left));
      const box: Box = [left - pad, y + dy - h / 2 - 1, left + w + pad, y + dy + h / 2 + 1];
      if (box[0] < 4 || box[1] < 4 || box[2] > width - 4 || box[3] > height - 4 || boxes.some((b) => hits(box, b))) continue;
      boxes.push(box);
      return [left, y + dy - h / 2];
    }
    return null;
  };

  const onOwnLand = (name: string) => {
    const reach = Math.max(18, k * (ROOM[name] ?? 2.6));
    return COUNTRY_SPOTS.filter(([dx, dy]) => Math.hypot(dx, dy) <= reach);
  };

  const stands = standsOf(input.places, project, selected);
  const pointed = stands.filter((s) => s.precision !== 'country');
  for (const stand of pointed) {
    const [x, y] = project(stand.lat, stand.lng);
    if (!near(x, y)) continue;
    const big = stand.key === selected;
    const slabs: Slab[] = stand.reports.map((r) => ({ key: r.key, level: r.level, alpha: input.alphaOf(r) }));
    const shape = shapeCore(slabs, big ? scale * 1.75 : scale, big ? Math.min(300, limit * 3) : limit);
    // Standing under the menu at the top a core is only a stub behind it; the list of places still has it.
    if (!big && input.obstacles.some((b) => b[1] < 80 && b[3] < height && hits([x - 4, y - 6, x + 4, y], b))) {
      out.unnamed++;
      continue;
    }
    out.cores.push({ stand, x, y, shape });
    // The open core carries its day marks on the right.
    boxes.push([x - shape.width / 2 - 1, y - shape.height, x + shape.width / 2 + (big && shape.columns.length === 1 ? 68 : 1), y + 5]);
  }
  // Painter's order: what stands further south is in front.
  out.cores.sort((a, b) => a.y - b.y);

  // One queue for both kinds: forty reports on a country outrank one on a town.
  const named = new Set(stands.filter((s) => s.precision === 'country').map((s) => s.places[0].name));
  const coreOf = new Map(out.cores.map((c) => [c.stand.key, c]));
  const queue = [...stands].sort((a, b) => Number(b.key === selected) - Number(a.key === selected) || weight(b) - weight(a));
  for (const stand of queue) {
    const shown = stand.reports.filter(input.inView);
    if (stand.precision !== 'country') {
      const core = coreOf.get(stand.key);
      if (!core) continue;
      const w = measure(stand.title, FONT.place) + measure(String(shown.length), FONT.count) + 26;
      const at = put(core.x, core.y, w, 25, PLACE_SPOTS(core.shape.height, core.shape.width));
      if (at) out.labels.push({ key: stand.key, kind: 'place', text: stand.title, x: at[0], y: at[1], stand, count: shown.length });
      else out.unnamed++;
      continue;
    }
    const name = stand.places[0].name;
    const anchor = COUNTRIES.find(([n]) => n === name);
    const [x, y] = anchor ? project(anchor[2], anchor[1]) : project(stand.lat, stand.lng);
    if (!near(x, y, 0)) continue;
    const text = (SHORT_NAME[name] ?? name).toLocaleUpperCase('tr');
    const letters = Math.ceil(measure(text, FONT.land, 1.9) + measure(String(shown.length), FONT.count) + 8);
    let bar = Math.round(Math.min(compact ? 104 : 168, 26 + Math.sqrt(stand.reports.length) * 15));
    let at = put(x, y, Math.max(bar, letters) + 12, 44, onOwnLand(name), 1, true);
    if (!at && bar > letters) {
      // A shorter bar beats no name at all.
      bar = letters;
      at = put(x, y, letters + 12, 44, onOwnLand(name), 1, true);
    }
    if (at) out.labels.push({ key: stand.key, kind: 'country', text, x: at[0], y: at[1], stand, count: shown.length, tally: tally(shown), bar });
    else out.unnamed++;
  }

  if (input.lettering) {
    for (const [name, lng, lat] of COUNTRIES) {
      if (named.has(name)) continue;
      const [x, y] = project(lat, lng);
      const text = (SHORT_NAME[name] ?? name).toLocaleUpperCase('tr');
      const at = near(x, y, 0) ? put(x, y, measure(text, FONT.land, 1.9), 16, [[0, 0], [0, 26], [0, -26]]) : null;
      if (at) out.labels.push({ key: `l-${name}`, kind: 'land', text, x: at[0], y: at[1] });
    }
    for (const [name, lng, lat] of SEAS) {
      const [x, y] = project(lat, lng);
      const at = near(x, y, 0) ? put(x, y, measure(name, FONT.sea), 20, [[0, 0], [0, 26], [0, -26], [24, 40], [-24, -40]]) : null;
      if (at) out.labels.push({ key: `s-${name}`, kind: 'sea', text: name, x: at[0], y: at[1] });
    }
    const pointNames = new Set(pointed.flatMap((s) => s.places.map((p) => p.name)));
    for (const [name, lng, lat, rank] of CITIES) {
      if (pointNames.has(name) || (rank === 2 && k < 32) || (rank === 3 && k < 56)) continue;
      const [x, y] = project(lat, lng);
      const at = near(x, y, 0) ? put(x, y, measure(name, FONT.city), 15, [[7, 0], [-7, 0], [0, 13], [0, -13]], 2) : null;
      if (!at) continue;
      out.labels.push({ key: `c-${name}`, kind: 'city', text: name, x: at[0], y: at[1] });
      out.dots.push([x, y]);
    }
  }
  return out;
}

const weight = (stand: Stand): number => stand.reports.length + Math.max(...stand.reports.map((r) => r.level)) * 3;
