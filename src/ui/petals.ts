// The drawing of the rank emblems and of the flower of the filter: one closed curve with lobes,
// repeated from the inside out, each time a little larger and turned a little further.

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

function outline(lobes: number): Point[] {
  const at = (radius: number, share: number): Point => {
    const angle = (share * 2 * Math.PI) / lobes;
    return [radius * Math.sin(angle), -radius * Math.cos(angle)];
  };
  return [
    at(TIP, 0),
    ...Array.from({ length: lobes }, (_, lobe) =>
      LOBE.map(([radius, share]) => at(radius, lobe + share)),
    ).flat(),
  ];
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
    const scale = inner + (outer - inner) * share;
    const angle = turn + (share - 0.5) * twist;
    const cos = scale * Math.cos(angle);
    const sin = scale * Math.sin(angle);
    points.forEach(([x, y], index) => {
      const command = index === 0 ? 'M' : index === 1 ? 'C' : ' ';
      path += `${command}${Math.round(x * cos - y * sin)} ${Math.round(x * sin + y * cos)}`;
    });
    path += 'Z';
  }
  return path;
}
