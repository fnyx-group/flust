import { PETALS_BOX, petalsPath, type Petals } from '@/ui/petals';

const flower: Petals = { lobes: 4, lines: 5, inner: 0.4, outer: 0.9, twist: 1, turn: 0 };

const curvesOf = (path: string) =>
  path
    .split('Z')
    .slice(0, -1)
    .map((curve) => {
      const numbers = (curve.match(/-?\d+/g) ?? []).map(Number);
      return Array.from(
        { length: numbers.length / 2 },
        (_, index) => [numbers[2 * index], numbers[2 * index + 1]] as [number, number],
      );
    });

const tipOf = (curve: [number, number][]) => curve[0] as [number, number];
const radius = ([x, y]: [number, number]) => Math.hypot(x, y);
// From the top, clockwise.
const angle = ([x, y]: [number, number]) => Math.atan2(x, -y);

it('draws every line, closed, with two curves for each lobe', () => {
  const curves = curvesOf(petalsPath(flower));
  expect(curves).toHaveLength(5);
  // The start, then three points for each curve.
  for (const curve of curves) expect(curve).toHaveLength(1 + 4 * 2 * 3);
});

it('ends each line where it started', () => {
  for (const curve of curvesOf(petalsPath({ ...flower, lobes: 7 }))) {
    expect(curve.at(-1)).toEqual(curve[0]);
  }
});

it('grows from the inner size to the outer one', () => {
  const sizes = curvesOf(petalsPath(flower)).map((curve) => radius(tipOf(curve)));
  expect(sizes[0]).toBeCloseTo(1280 * 0.4, -1);
  expect(sizes.at(-1)).toBeCloseTo(1280 * 0.9, -1);
  expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
});

it('turns by the twist from the first line to the last, around the turn', () => {
  const angles = curvesOf(petalsPath({ ...flower, turn: 0.2 })).map((c) => angle(tipOf(c)));
  expect(angles[0]).toBeCloseTo(0.2 - 0.5, 2);
  expect(angles[2]).toBeCloseTo(0.2, 2);
  expect(angles[4]).toBeCloseTo(0.2 + 0.5, 2);
});

it('stays in its box, down to the points that pull the curves', () => {
  for (const lobes of [3, 4, 6, 8, 12]) {
    const points = curvesOf(petalsPath({ ...flower, lobes, outer: 0.96 })).flat();
    for (const [x, y] of points) {
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(1.02 * (PETALS_BOX / 2));
    }
  }
});

it('draws a single line at its outer size', () => {
  const [curve] = curvesOf(petalsPath({ ...flower, lines: 1 }));
  expect(radius(tipOf(curve as [number, number][]))).toBeCloseTo(1280 * 0.9, -1);
});
