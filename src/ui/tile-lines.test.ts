import {
  BENT_LINES,
  RING_LINES,
  sideLines,
  STRAIGHT_LINES,
  SWELL_LINES,
  TILE_BOX,
} from '@/ui/tile-lines';

const MIDDLE = TILE_BOX / 2;

// Where the lines meet the edges of the tile: on the top, and on the side they leave by.
const startsOf = (path: string) =>
  [...path.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
const bendEnds = [...BENT_LINES.matchAll(/A\S+ \S+ 0 0 0 (\d+) (\d+)/g)].map(([, x, y]) => [
  Number(x),
  Number(y),
]);
const sorted = (values: (number | undefined)[]) => values.map(Number).sort((a, b) => a - b);

it('meets the lines of the next tile, whatever its shape and its turn', () => {
  const across = sorted(startsOf(STRAIGHT_LINES).map(([x]) => x));
  expect(across).toHaveLength(8);
  // Turned halfway, the lines are at the same places.
  expect(sorted(across.map((x) => TILE_BOX - x))).toEqual(across);
  expect(sorted(startsOf(BENT_LINES).map(([x]) => x))).toEqual(across);
  expect(bendEnds.every(([x]) => x === TILE_BOX)).toBe(true);
  expect(sorted(bendEnds.map(([, y]) => y))).toEqual(across);
  expect(sorted(startsOf(sideLines(80)).map(([, y]) => y))).toEqual(across);
});

it('bends around one corner, so that the lines never cross', () => {
  startsOf(BENT_LINES).forEach(([x = 0, y], index) => {
    expect(y).toBe(0);
    expect(TILE_BOX - x).toBe(bendEnds[index]?.[1]);
  });
});

it('has numbers only', () => {
  for (const path of [BENT_LINES, STRAIGHT_LINES, SWELL_LINES, RING_LINES, sideLines(41.3)]) {
    expect(path).toMatch(/^[MCSAVHa\d. -]+$/);
  }
  expect(startsOf(RING_LINES).every(([x = 0]) => x > 0 && x < MIDDLE)).toBe(true);
});
