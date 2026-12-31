import { describe, expect, it } from 'vitest';
import { hangFlags } from '../flags';
import type { Box } from '../placement';

const plate = ([x, y]: [number, number], [dx, dy]: [number, number]): Box => [x + dx - 14, y + dy - 11, x + dx + 14, y + dy + 11];
const over = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

describe('hangFlags', () => {
  it('hangs upright where nothing is in the way', () => {
    expect(hangFlags([[200, 200]], [], 400, 400)).toEqual([[14, -22]]);
  });

  it('never covers a core or a name', () => {
    const taken: Box[] = [[170, 120, 215, 205], [120, 208, 260, 234]];
    const at: [number, number] = [195, 190];
    const box = plate(at, hangFlags([at], taken, 400, 400)[0]);
    expect(taken.some((t) => over(box, t))).toBe(false);
  });

  it('keeps two flags apart', () => {
    const points: Array<[number, number]> = [[200, 200], [204, 202]];
    const [a, b] = hangFlags(points, [], 400, 400);
    expect(over(plate(points[0], a), plate(points[1], b))).toBe(false);
  });
});
