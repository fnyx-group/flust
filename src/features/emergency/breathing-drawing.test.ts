import * as fc from 'fast-check';

import {
  CLOSED_REACH,
  closedShare,
  flowerSize,
  heartSize,
  imageSize,
  OUTLINE,
  OUTLINE_BOX,
  outerSize,
  outerTurn,
  petalFills,
} from '@/features/emergency/breathing-drawing';

type Point = [x: number, y: number];

// The formula of the mock-up, in tenths of its unit.
const radiusAt = (angle: number) => 860 + 440 * ((1 + Math.cos(8 * angle)) / 2) ** 0.9;
const TIP = 1300;

// Points along each curve of the outline.
const points = (() => {
  const [start = '', ...curves] = OUTLINE.slice(1, -1).split('C');
  const pairs = (text: string) => {
    const numbers = text.split(' ').map(Number);
    return Array.from({ length: numbers.length / 2 }, (_, index): Point => [
      numbers[2 * index] ?? NaN,
      numbers[2 * index + 1] ?? NaN,
    ]);
  };
  let from = pairs(start)[0] as Point;
  return curves.flatMap((curve) => {
    const [a, b, to] = pairs(curve) as [Point, Point, Point];
    const along = Array.from({ length: 10 }, (_, step): Point => {
      const t = step / 10;
      const at = (axis: 0 | 1) =>
        (1 - t) ** 3 * from[axis] +
        3 * (1 - t) ** 2 * t * a[axis] +
        3 * (1 - t) * t ** 2 * b[axis] +
        t ** 3 * to[axis];
      return [at(0), at(1)];
    });
    from = to;
    return along;
  });
})();

const placed = ([x, y]: Point, [a, b, c, d]: readonly number[]): Point => [
  (a ?? NaN) * x + (c ?? NaN) * y,
  (b ?? NaN) * x + (d ?? NaN) * y,
];
// How far a point is out of the outline, along the line from the center.
const beyond = ([x, y]: Point) => Math.hypot(x, y) - radiusAt(Math.atan2(x, -y));

const STILLS = [0, 1];
const openings = fc.double({ min: 0, max: 1, noNaN: true });

it('draws the eight petals of the mock-up in one short closed line', () => {
  expect(points).toHaveLength(8 * 8 * 10);
  expect(OUTLINE).toMatch(/^M[^MZ]+Z$/);
  expect(OUTLINE.length).toBeLessThan(3_000);
  for (const point of points) expect(Math.abs(beyond(point))).toBeLessThan(1.5);
});

it('keeps the whole outline in its image', () => {
  const farthest = Math.max(...points.flat().map(Math.abs));
  expect(farthest).toBeGreaterThan(0.98 * TIP);
  expect(farthest).toBeLessThan(OUTLINE_BOX / 2);
});

it.each(STILLS)('goes from the edge of the petals to the heart without a step, open %s', (open) => {
  const fills = petalFills(open);
  expect(fills[0]?.share).toBe(1);
  expect(fills[0]?.transform.map(Math.abs)).toEqual([1, 0, 0, 1, 0, 0]);
  expect(fills.at(-1)?.share).toBe(0);
  const sizes = fills.map(({ transform: [a, b] }) => Math.hypot(a, b));
  expect((sizes.at(-1) ?? 0) * outerSize(open)).toBeCloseTo(0.62);
  // A step this small is a point and a half on the largest flower.
  for (const [index, size] of sizes.slice(1).entries()) {
    expect((sizes[index] ?? 0) - size).toBeGreaterThan(0);
    expect((sizes[index] ?? 0) - size).toBeLessThan(0.0105);
  }
});

it.each(STILLS)('never fills out of the outline, open %s', (open) => {
  for (const { transform } of petalFills(open)) {
    for (const point of points) expect(beyond(placed(point, transform))).toBeLessThan(1.5);
  }
});

it('turns the petals, more once open', () => {
  const turned = (open: number) => {
    const [a = 0, b = 0] = petalFills(open).at(-1)?.transform ?? [];
    return -Math.atan2(b, a);
  };
  expect(turned(0)).toBeCloseTo(0.132, 2);
  expect(turned(1)).toBeCloseTo(0.268, 2);
  expect(outerTurn(0)).toBeCloseTo(0.066, 2);
  expect(outerTurn(1)).toBeCloseTo(0.274, 2);
});

it('shows the closed image alone once closed, the open one once open', async () => {
  expect(closedShare(0)).toBe(1);
  expect(closedShare(1)).toBe(0);
  // Where a petal has this size, its shade is the one that the mock-up computes for this opening.
  const shade = (open: number, size: number) =>
    1 - ((1 - size) * outerSize(open)) / (outerSize(open) - 0.62);
  await fc.assert(
    fc.property(openings, (open) => {
      const blended = closedShare(open) * shade(0, 0.9) + (1 - closedShare(open)) * shade(1, 0.9);
      expect(blended).toBeCloseTo(shade(open, 0.9));
    }),
  );
});

it('keeps the flower in its square, and its heart as in the mock-up', () => {
  const tips = (size: number, open: number) =>
    (imageSize(size) * outerSize(open) * TIP) / OUTLINE_BOX;
  expect(tips(315, 1)).toBeCloseTo((0.96 * 130 * 315) / 258);
  expect(tips(315, 1)).toBeLessThan(315 / 2);
  expect(tips(315, 0)).toBeCloseTo(CLOSED_REACH * 315);
  expect(heartSize(344, 1) / 344).toBeCloseTo(108 / 258, 2);
});

it('leaves petals to see around the heart, even closed on a small screen with large text', () => {
  for (const scale of [1, 1.5]) {
    const size = flowerSize(320, 300, scale);
    expect(2 * CLOSED_REACH * size - heartSize(size, scale)).toBeGreaterThanOrEqual(39);
  }
});
