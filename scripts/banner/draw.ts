// The drawing of the README banner, after scripts/banner.py of the organization profile, which
// follows the signal field of fnyx-group.org. It is a Truchet tiling of quarter circles, taken from
// the quarter circle of the logo. Each 48px tile holds two arcs of radius 24 that join the middles
// of two adjacent sides, around two opposite corners. The orientation of each tile is drawn with a
// seeded generator, so the drawing is reproducible.
//
// The banner is 1280px by 400px. The tiles cover 1296px by 432px and the banner keeps the middle,
// so the lines run off every edge. The background is filled, because GitHub also shows the README
// on a light page. The logo sits in a clearing in the middle. Its shapes are read from the logo
// file, so the banner holds no text and needs no font.
//
// The arcs are chained into continuous curves, so the points of light travel along the curves
// instead of blinking in place.

type Point = readonly [number, number];
type Arc = readonly [start: Point, corner: Point, end: Point];

const COLS = 27;
const ROWS = 9;
const TILE = 48;
const RADIUS = TILE / 2;
const WIDTH = 1280;
const HEIGHT = 400;
const CROP_X = (COLS * TILE - WIDTH) / 2;
const CROP_Y = (ROWS * TILE - HEIGHT) / 2;
const SEED = 2026;

const BACKGROUND = '#0F0F0E';
const BASE_COLOR = '#2A2925';
const LIGHT_COLOR = '#EAE7DD';
const STROKE_WIDTH = '1.5';
const DASH = '4 182';
const DASH_END = '-1860';
const DURATION = '26s';

// The logo file has 40 units of padding around its shapes, on every side.
const LOGO_PADDING = 40;
const LOGO_WIDTH = 300;

// Mulberry32: a small generator with a 32-bit state, enough to orient tiles.
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

// The clearing, in tiles, centred on the banner.
export function isEmpty(col: number, row: number): boolean {
  return col >= 9 && col < 18 && row >= 2 && row < 7;
}

export function arcs(): Arc[] {
  const random = seeded(SEED);
  const result: Arc[] = [];
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      // Draw for every tile, so the empty ones do not shift the others.
      const flip = random() < 0.5;
      if (isEmpty(col, row)) continue;
      const x = col * TILE;
      const y = row * TILE;
      const top: Point = [x + RADIUS, y];
      const bottom: Point = [x + RADIUS, y + TILE];
      const left: Point = [x, y + RADIUS];
      const right: Point = [x + TILE, y + RADIUS];
      if (flip) {
        result.push([top, [x + TILE, y], right], [bottom, [x, y + TILE], left]);
      } else {
        result.push([top, [x, y], left], [bottom, [x + TILE, y + TILE], right]);
      }
    }
  }
  return result;
}

const key = ([x, y]: Point) => `${x},${y}`;

// Joins the arcs that share an end into curves, each a list of the indexes of its arcs and the
// points it passes through.
export function chains(all: readonly Arc[]): { arcs: number[]; points: Point[] }[] {
  const ends = new Map<string, number[]>();
  all.forEach(([start, , end], index) => {
    for (const point of [start, end])
      ends.set(key(point), [...(ends.get(key(point)) ?? []), index]);
  });
  const used = new Set<number>();

  function walk(from: Point, first: number) {
    const points: Point[] = [from];
    const indexes: number[] = [];
    let point = from;
    let index: number | undefined = first;
    while (index !== undefined && !used.has(index)) {
      used.add(index);
      indexes.push(index);
      const [start, , end] = all[index]!;
      point = key(point) === key(start) ? end : start;
      points.push(point);
      index = ends.get(key(point))!.find((other) => !used.has(other));
    }
    return { arcs: indexes, points };
  }

  const result: { arcs: number[]; points: Point[] }[] = [];
  // Open curves first, from one of their two loose ends, in a fixed order.
  const loose = [...ends.entries()]
    .filter(([, indexes]) => indexes.length === 1)
    .map(([point, indexes]) => ({
      point: point.split(',').map(Number) as [number, number],
      index: indexes[0]!,
    }))
    .sort((a, b) => a.point[0] - b.point[0] || a.point[1] - b.point[1]);
  for (const { point, index } of loose) {
    if (!used.has(index)) result.push(walk(point, index));
  }
  // What is left are closed loops.
  all.forEach(([start], index) => {
    if (!used.has(index)) result.push(walk(start, index));
  });
  return result;
}

// The SVG sweep flag of the quarter circle from start to end around corner.
function sweep(start: Point, end: Point, corner: Point): number {
  const ax = start[0] - corner[0];
  const ay = start[1] - corner[1];
  const bx = end[0] - corner[0];
  const by = end[1] - corner[1];
  return ax * by - ay * bx > 0 ? 1 : 0;
}

function pathData(points: readonly Point[], corners: ReadonlyMap<string, Point>): string {
  const [first, ...rest] = points;
  let data = `M${first![0]} ${first![1]}`;
  let previous = first!;
  for (const point of rest) {
    const flag = sweep(previous, point, corners.get(`${key(previous)} ${key(point)}`)!);
    data += `A${RADIUS} ${RADIUS} 0 0 ${flag} ${point[0]} ${point[1]}`;
    previous = point;
  }
  return data;
}

// The shapes of the logo file, scaled and centred on the banner.
function logo(file: string): string {
  const match = /<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*)<\/svg>/.exec(file);
  if (match === null) throw new Error('The logo file has no svg element with a viewBox');
  const [vx, vy, vw, vh] = match[1]!.trim().split(/\s+/).map(Number) as [
    number,
    number,
    number,
    number,
  ];
  const scale = LOGO_WIDTH / (vw - 2 * LOGO_PADDING);
  // The padding is the same on every side, so centring the view box of the file centres its
  // shapes.
  const cx = CROP_X + WIDTH / 2 - (vx + vw / 2) * scale;
  const cy = CROP_Y + HEIGHT / 2 - (vy + vh / 2) * scale;
  return `<g transform="translate(${cx.toFixed(3)} ${cy.toFixed(3)}) scale(${scale.toFixed(5)})">${match[2]}</g>\n`;
}

function svg(curves: readonly string[], logoShapes: string, moving: boolean): string {
  const paths = curves.map((d) => `<path d="${d}"/>`).join('\n');
  const animation = moving
    ? `<animate attributeName="stroke-dashoffset" from="0" to="${DASH_END}" dur="${DURATION}" calcMode="linear" repeatCount="indefinite"/>\n`
    : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${CROP_X} ${CROP_Y} ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">\n` +
    `<rect x="${CROP_X}" y="${CROP_Y}" width="${WIDTH}" height="${HEIGHT}" fill="${BACKGROUND}"/>\n` +
    `<defs>\n<g id="c" fill="none">\n${paths}\n</g>\n</defs>\n` +
    `<use href="#c" stroke="${BASE_COLOR}" stroke-width="${STROKE_WIDTH}"/>\n` +
    `<g stroke="${LIGHT_COLOR}" stroke-width="${STROKE_WIDTH}" stroke-linecap="round" stroke-dasharray="${DASH}" stroke-dashoffset="0">\n` +
    animation +
    `<use href="#c"/>\n</g>\n` +
    logoShapes +
    `</svg>\n`
  );
}

// The banner with the moving lights, and the same drawing without movement for reduced motion.
export function banner(logoFile: string): {
  moving: string;
  still: string;
  arcs: number;
  curves: number;
} {
  const all = arcs();
  const corners = new Map<string, Point>();
  for (const [start, corner, end] of all) {
    corners.set(`${key(start)} ${key(end)}`, corner);
    corners.set(`${key(end)} ${key(start)}`, corner);
  }
  const random = seeded(SEED + 1);
  const curves = chains(all).map(({ points }) =>
    // Half the curves run the other way, so the lights cross each other.
    pathData(random() < 0.5 ? [...points].reverse() : points, corners),
  );
  const shapes = logo(logoFile);
  return {
    moving: svg(curves, shapes, true),
    still: svg(curves, shapes, false),
    arcs: all.length,
    curves: curves.length,
  };
}
