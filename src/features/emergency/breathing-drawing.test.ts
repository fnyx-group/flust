import * as fc from 'fast-check';

import {
  FLOWER_CLOSED,
  PETAL_SHADE,
  PETAL_TURNS,
  petalCover,
  petalPath,
  petalShape,
} from '@/features/emergency/breathing-drawing';
import { PETALS_BOX, petalsPath } from '@/ui/petals';

type Point = [x: number, y: number];

const EDGE = PETALS_BOX / 2;
// How far the tips of the petals go in the box.
const TIP = 1280;

// Two for each line: from the hollow to the next tip, then from the tip toward the hollow.
const piecesOf = (path: string) =>
  path
    .split('M')
    .slice(1)
    .map((line) => {
      const numbers = (line.match(/-?\d+/g) ?? []).map(Number);
      return Array.from({ length: numbers.length / 2 }, (_, index): Point => [
        numbers[2 * index] ?? 0,
        numbers[2 * index + 1] ?? 0,
      ]);
    });
const fromTip = (open: number) => piecesOf(petalPath(open)).filter((_, piece) => piece % 2 === 1);
const toNextTip = (open: number) => piecesOf(petalPath(open)).filter((_, piece) => piece % 2 === 0);
const tips = (open: number) => fromTip(open).map((line) => line[0] as Point);
const radius = ([x, y]: Point) => Math.hypot(x, y);
const angle = ([x, y]: Point) => Math.atan2(x, -y);
const farthest = (open: number) => Math.max(...tips(open).map(radius));

const openings = fc.double({ min: 0, max: 1, noNaN: true });

it('joins its eight petals into closed lines, however open it is', async () => {
  expect(PETAL_TURNS).toHaveLength(8);
  await fc.assert(
    fc.property(openings, (open) => {
      const ends = toNextTip(open).map((line) => line.at(-1) as Point);
      for (const [index, [x, y]] of tips(open).entries()) {
        const [endX, endY] = ends[index] as Point;
        // The start of the next petal: this one, turned by an eighth.
        const half = Math.SQRT1_2;
        expect(Math.abs(endX - (x - y) * half)).toBeLessThan(2);
        expect(Math.abs(endY - (x + y) * half)).toBeLessThan(2);
      }
    }),
  );
});

it('stays inside its box, and draws a short path', async () => {
  await fc.assert(
    fc.property(openings, (open) => {
      const path = petalPath(open);
      expect(tips(open)).toHaveLength(48);
      const all = [...piecesOf(path), ...piecesOf(petalShape(open))];
      expect(Math.max(...all.flat(2).map(Math.abs))).toBeLessThan(EDGE);
      expect(path.length).toBeLessThan(4_000);
    }),
  );
});

it('grows as it opens, from the size that leaves room for the disk', () => {
  expect(farthest(0) / TIP).toBeCloseTo(FLOWER_CLOSED, 2);
  expect(farthest(1) / TIP).toBeCloseTo(0.96, 2);
  const sizes = [0, 0.2, 0.4, 0.6, 0.8, 1].map(farthest);
  expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
});

it('turns its lines away from one another as it opens, and not in one piece', () => {
  const spread = (open: number) => {
    const angles = tips(open).map(angle);
    return (angles.at(-1) ?? 0) - (angles[0] ?? 0);
  };
  expect(spread(1)).toBeGreaterThan(1.8 * spread(0));

  const gap = (open: number) => {
    const sizes = tips(open).map(radius);
    return (sizes.at(-1) ?? 0) - (sizes[0] ?? 0);
  };
  expect(gap(1)).toBeGreaterThan(1.8 * gap(0));
});

it('moves by less than two points between two drawings close in time', () => {
  // A point is about 8 units on the largest flower. The quickest moment of the inhale opens it by a
  // seventy-fifth in a thirtieth of a second.
  const [before, after] = [piecesOf(petalPath(0.5)), piecesOf(petalPath(0.5 + 1 / 75))];
  before.flat().forEach(([x, y], index) => {
    const [toX, toY] = after.flat()[index] as Point;
    expect(Math.hypot(toX - x, toY - y)).toBeLessThan(16);
  });
});

it('opens nearly on the flower of the emblems', () => {
  const emblem = piecesOf(
    petalsPath({
      lobes: 8,
      lines: 48,
      inner: 0.55,
      outer: 0.96,
      twist: (0.63 * 4.01) / 8,
      turn: 0.14,
    }),
  );
  tips(1).forEach((tip, index) => {
    const [x, y] = emblem[index]?.[0] as Point;
    expect(Math.hypot(tip[0] - x, tip[1] - y)).toBeLessThan(30);
  });
});

it('fills one closed shape under the lines, from the first one to the last', async () => {
  await fc.assert(
    fc.property(openings, (open) => {
      const shape = petalShape(open);
      expect(shape).toMatch(/^M[^MZ]+Z$/);
      const sizes = (piecesOf(shape)[0] ?? []).map(radius);
      const [first, last] = [tips(open)[0] as Point, tips(open).at(-1) as Point].map(radius);
      // Its tips are the ones of the first and of the last line.
      expect(sizes.some((size) => Math.abs(size - (first ?? 0)) < 2)).toBe(true);
      expect(sizes.some((size) => Math.abs(size - (last ?? 0)) < 2)).toBe(true);
    }),
  );
});

it('is solid when it is closed, and lets the ground show between the lines when it is open', () => {
  expect(petalCover(0)).toBe(1);
  expect(petalCover(1)).toBe(0);
  const covers = [0, 0.2, 0.4, 0.6, 0.8, 1].map(petalCover);
  expect(covers).toEqual([...covers].sort((a, b) => b - a));
  const opacities = PETAL_SHADE.stops.map(({ opacity }) => opacity);
  expect(opacities[0]).toBe(1);
  expect(opacities.at(-1)).toBe(1);
  expect(Math.min(...opacities)).toBeLessThan(0.5);
});
