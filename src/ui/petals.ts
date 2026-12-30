// The drawing of the rank emblems and of the breathing flower: one closed curve with lobes, repeated
// from the inside out, each time a little larger and turned a little further.

// The drawing lies in a square of this side, centered on 0,0. The coordinates are written as whole
// numbers, so the square is large enough for one unit to be under a tenth of a point on screen.
export const PETALS_BOX = 2600;

export type Petals = {
  readonly lobes: number;
  // How many times the curve is drawn.
  readonly lines: number;
  // The size of the first and of the last curve, in shares of the largest lobe that fits the box.
  readonly inner: number;
  readonly outer: number;
  // From the first curve to the last one, in radians.
  readonly twist: number;
  // Of the whole drawing, in radians.
  readonly turn: number;
};

type Point = readonly [x: number, y: number];

// One lobe, from its tip to the next one: distances from the center, and angles in shares of a
// lobe. Two cubic curves, each with two control points, then its end.
const TIP = 1280;
const LOBE: readonly (readonly [radius: number, share: number])[] = [
  [1370, 0.24],
  [760, 0.28],
  [730, 0.5],
  [760, 0.72],
  [1370, 0.76],
  [TIP, 1],
];

// The first `drawn` lobes of a curve that has `lobes` of them, from the tip at the top, clockwise.
export function outline(lobes: number, drawn = lobes): Point[] {
  const at = (radius: number, share: number): Point => {
    const angle = (share * 2 * Math.PI) / lobes;
    return [radius * Math.sin(angle), -radius * Math.cos(angle)];
  };
  return [
    at(TIP, 0),
    ...Array.from({ length: drawn }, (_, lobe) =>
      LOBE.map(([radius, share]) => at(radius, lobe + share)),
    ).flat(),
  ];
}

// Around the center, clockwise, in radians.
export function rotated([x, y]: Point, angle: number): Point {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x * cos - y * sin, x * sin + y * cos];
}

// The first curve of an outline, from its start to this share of it.
export function startOf([a, b, c, d]: readonly Point[], share: number): Point[] {
  if (a === undefined || b === undefined || c === undefined || d === undefined) return [];
  const between = (from: Point, to: Point): Point => [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
  ];
  const [ab, bc, cd] = [between(a, b), between(b, c), between(c, d)];
  const [abc, bcd] = [between(ab, bc), between(bc, cd)];
  return [a, ab, abc, between(abc, bcd)];
}

// The outline at another size and turned, as a line to draw. It starts on its own, or with 'L' from
// where the path is.
export function turned(
  points: readonly Point[],
  scale: number,
  angle: number,
  start: 'M' | 'L' = 'M',
): string {
  'worklet';
  const cos = scale * Math.cos(angle);
  const sin = scale * Math.sin(angle);
  let line = '';
  points.forEach(([x, y], index) => {
    const command = index === 0 ? start : index === 1 ? 'C' : ' ';
    line += `${command}${Math.round(x * cos - y * sin)} ${Math.round(x * sin + y * cos)}`;
  });
  return line;
}

// Every curve in one path, which is one element to draw whatever the number of lines. `from` and `to`
// keep only some of the lines, each at its place, for a drawing in several layers.
export function petalsPath(
  { lobes, lines, inner, outer, twist, turn }: Petals,
  from = 0,
  to = lines,
): string {
  const points = outline(lobes);
  let path = '';
  for (let line = from; line < to; line += 1) {
    const share = lines === 1 ? 1 : line / (lines - 1);
    path += `${turned(points, inner + (outer - inner) * share, turn + (share - 0.5) * twist)}Z`;
  }
  return path;
}
