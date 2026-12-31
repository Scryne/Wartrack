import type { Box } from './placement';

/** The plate of a flag, and its first place: right on top of its pole. */
const PLATE = { width: 28, height: 22 };
const UPRIGHT: [number, number] = [14, -22];
const RINGS = [34, 48, 64, 82, 102, 124];
const DIRECTIONS = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2 - Math.PI / 2);

const hits = (a: Box, b: Box): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * Where the plate of each flag hangs, as an offset from the point it marks.
 * The operator's own mark never lies over a core or a name: it moves aside,
 * the nearest free spot first, and its pole still ends at the point. With no
 * free spot at all it stays put, underneath them.
 */
export function hangFlags(points: Array<[number, number]>, taken: Box[], width: number, height: number): Array<[number, number]> {
  const used = [...taken];
  const spots = [UPRIGHT, [-14, -22] as [number, number], ...RINGS.flatMap((r) => DIRECTIONS.map((a) => [Math.cos(a) * r, Math.sin(a) * r] as [number, number]))];
  return points.map(([x, y]) => {
    if (x < 0 || y < 0 || x > width || y > height) return UPRIGHT;
    for (const [dx, dy] of spots) {
      const box: Box = [x + dx - PLATE.width / 2, y + dy - PLATE.height / 2, x + dx + PLATE.width / 2, y + dy + PLATE.height / 2];
      if (box[0] < 4 || box[1] < 4 || box[2] > width - 4 || box[3] > height - 4 || used.some((b) => hits(box, b))) continue;
      used.push(box);
      return [Math.round(dx), Math.round(dy)];
    }
    return UPRIGHT;
  });
}

/** Moves the drawn flag; its pole follows. */
export function hang(marker: HTMLElement | undefined, [dx, dy]: [number, number]): void {
  if (!marker) return;
  marker.style.setProperty('--dx', `${dx}px`);
  marker.style.setProperty('--dy', `${dy}px`);
  // The classic flag stands on a straight pole beside its plate.
  const upright = Math.abs(dx) === 14 && dy === -22;
  marker.style.setProperty('--pole', `${upright ? 33 : Math.round(Math.hypot(dx, dy))}px`);
  marker.style.setProperty('--lean', `${upright ? 0 : Math.atan2(dx, -dy).toFixed(3)}rad`);
}
