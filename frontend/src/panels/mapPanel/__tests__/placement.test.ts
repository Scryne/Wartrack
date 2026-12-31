import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Place, Precision, Report } from '../../../lib/places';
import { place, standsOf, type PlacementInput } from '../placement';

const report = (key: string): Report => ({ key, at: 0, level: 1 }) as Report;
const at = (name: string, lat: number, lng: number, n = 1, precision: Precision = 'place'): Place => ({
  key: `${lat},${lng}${precision === 'country' ? ',u' : ''}`,
  name,
  lat,
  lng,
  precision,
  area: 'levant',
  level: 1,
  reports: Array.from({ length: n }, (_, i) => report(`${name}${i}`))
});
const K = 40;
const project = (lat: number, lng: number): [number, number] => [(lng - 30) * K, (40 - lat) * K];
const input = (places: Place[], over: Partial<PlacementInput> = {}): PlacementInput => ({
  project,
  k: K,
  width: 1200,
  height: 800,
  places,
  obstacles: [],
  selected: null,
  inView: () => true,
  alphaOf: () => 1,
  scale: 1,
  limit: 40,
  lettering: true,
  ...over
});
const crowd = Array.from({ length: 80 }, (_, i) => at(`Yer ${i}`, 31 + (i % 9) * 0.4, 34 + Math.floor(i / 9) * 0.5, 1 + (i % 7)));

describe('map placement', () => {
  // jsdom has no canvas; widths fall back to the letter count.
  beforeAll(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  it('merges points that would stand in each other and loses no report', () => {
    const stands = standsOf(crowd, project, null);
    expect(stands.length).toBeLessThan(crowd.length);
    expect(stands.reduce((n, s) => n + s.reports.length, 0)).toBe(crowd.reduce((n, p) => n + p.reports.length, 0));
  });

  it('never merges a selected place or a country-wide one into a neighbour', () => {
    const places = [at('Gazze', 31.5, 34.45), at('Aşkelon', 31.6, 34.5), at('İsrail', 31.55, 34.5, 5, 'country')];
    expect(standsOf(places, project, null)).toHaveLength(2);
    expect(standsOf(places, project, places[0].key)).toHaveLength(3);
  });

  it('raises no core for a country-wide report', () => {
    const { cores, labels } = place(input([at('İran', 32.4, 53.7, 33, 'country')]));
    expect(cores).toHaveLength(0);
    expect(labels.some((l) => l.count === 33)).toBe(true);
  });

  it('keeps the heaviest name on screen when its core stands at the edge', () => {
    const { labels } = place(input([at('Levant, 10 yer', 32, 30.6, 40)], { obstacles: [[60, 100, 1200, 315]], lettering: false, compact: true }));
    const name = labels.find((l) => l.text.startsWith('Levant'));
    expect(name?.x).toBeGreaterThanOrEqual(4);
  });

  it('draws no stub of a core under the menu on a phone', () => {
    const places = [at('Ankara', 38, 32, 3), at('Riyad', 30, 40, 3)];
    const menu: PlacementInput['obstacles'] = [[0, 0, 1200, 90]];
    expect(place(input(places, { obstacles: menu, compact: true })).cores.map((c) => c.stand.title)).toEqual(['Riyad']);
    expect(place(input(places, { obstacles: menu })).cores).toHaveLength(2);
  });

  it('keeps names out of the panels', () => {
    const obstacles: PlacementInput['obstacles'] = [[0, 0, 1200, 380]];
    const { labels } = place(input(crowd, { obstacles }));
    for (const label of labels.filter((l) => l.stand)) expect(label.y).toBeGreaterThanOrEqual(380);
  });

  it('counts the names that found no room instead of overlapping them', () => {
    const result = place(input(crowd, { width: 390, height: 400 }));
    expect(result.unnamed).toBeGreaterThan(0);
  });

  it('drops a country name rather than letting it drift onto a neighbour', () => {
    const syria = at('Suriye', 35, 38, 6, 'country');
    const [x, y] = project(35, 38);
    const { labels } = place(input([syria], { k: 11, obstacles: [[x - 90, y - 50, x + 90, y + 50]] }));
    expect(labels.some((l) => l.count === 6)).toBe(false);
  });

  it('keeps the middle of a country name over that country when it has to move', () => {
    const iran = at('İran', 32, 54, 90, 'country');
    const [x, y] = project(33.2, 55.4);
    const { labels } = place(input([iran], { k: 15, obstacles: [[x - 10, y - 10, x + 10, y + 10]] }));
    const label = labels.find((l) => l.count === 90);
    expect(label).toBeDefined();
    expect(Math.abs((label?.x ?? 0) + (label?.bar ?? 0) / 2 + 6 - x)).toBeLessThanOrEqual(15 * 6);
  });

  it('names forty reports on a country before one on a town in the same spot', () => {
    const iran = at('İran', 33.2, 55.4, 40, 'country');
    const town = at('Yezd', 33.2, 55.4, 1);
    const { labels } = place(input([town, iran], { k: 9 }));
    expect(labels.some((l) => l.kind === 'country')).toBe(true);
  });
});
