import { tapDepth, type WaveTap } from '@/ui/wave-life';
import { edgeStops, veilPath, WAVE_WIDTH, type Height, type Size } from '@/ui/wave-path';

// The drawing of a wave: four veils of silk from edge to edge, translucent, that slide over one
// another. Nothing in it is a line: thin lines close to one another shimmer as they move. The paths are
// computed again for each drawing, off the JavaScript thread, so everything here that takes part in it
// is a worklet.

// A veil is what lies between two edges that go up and down on their own.
type Veil = {
  // Its middle and its thickness, in points.
  readonly place: number;
  readonly thick: number;
  // Its swell: how high, its length and its speed, in points and in radians a second, and its start.
  readonly high: number;
  readonly length: number;
  readonly speed: number;
  readonly start: number;
  // Where its ripple starts.
  readonly ripple: number;
};

// From the back to the front.
const VEILS: readonly Veil[] = [
  { place: -46, thick: 52, high: 30, length: 74, speed: -0.46, start: 0, ripple: 0 },
  { place: -14, thick: 58, high: 34, length: 88, speed: 0.36, start: 1.7, ripple: 1 },
  { place: 14, thick: 46, high: 28, length: 69, speed: -0.5, start: 3.4, ripple: 2 },
  { place: 30, thick: 34, high: 24, length: 97, speed: 0.42, start: 5, ripple: 3 },
];

// The lower edge has a swell of its own, a little lower, shorter and later than the upper one, which
// also has a ripple.
const LOWER = { high: 0.9, length: 0.86, speed: 0.9, later: 0.9 } as const;
const RIPPLE = { high: 6, length: 41, speed: 0.3 } as const;

// Where the edges of a veil would cross, it stays this thick, in points of a whole drawing. On any
// screen and after any tap, it keeps the second one, in points of that screen: thinner, it would
// tremble like a line.
const THINNEST = 8;
const THINNEST_ON_SCREEN = 3.2;

// How much of the wave of home there is in a wave: 1 for all of it.
export type WaveShares = {
  // How high the edges go up and down.
  readonly swell: number;
  // How thick the veils are, and how far apart.
  readonly body: number;
};

// The wave at one moment.
export type WaveShape = WaveShares & {
  // The seconds it has moved for.
  readonly time: number;
};

// The wave at one place, for a wave that is not the same from one side to the other.
export type WavePlace = WaveShape & {
  // How much its shares change in a point to the right.
  readonly swellSlope: number;
  readonly bodySlope: number;
  // How long its swells are, in shares of the ones of home. The same everywhere.
  readonly length: number;
};

// The room of a wave. The heights are counted from the middle of the drawing, in points on a screen
// WAVE_WIDTH points wide.
export type WaveSheet = {
  readonly height: number;
  readonly scale: number;
  // What the shape has in the middle of the drawing.
  readonly middle: number;
  // Of a veil: for the shape, before it is made larger or smaller, and in the drawing.
  readonly thinnest: number;
  readonly least: number;
};

type Fit = Pick<WaveSheet, 'scale' | 'middle' | 'thinnest'>;

function fit(height: number, all: readonly WaveShares[], thinnest: number): Fit {
  let top = Infinity;
  let bottom = -Infinity;
  for (const { swell, body } of all) {
    for (const { place, thick, high } of VEILS) {
      const upper = swell * (high + RIPPLE.high);
      const lower = swell * LOWER.high * high;
      // What keeps the veil from being too thin also moves its edges, the most where it is thin.
      const over = (at: number) => (Math.hypot(Math.max(0, at), thinnest) - Math.max(0, at)) / 2;
      top = Math.min(top, body * (place - thick / 2) - upper - over(body * thick + upper - lower));
      bottom = Math.max(
        bottom,
        body * (place + thick / 2) + lower + over(body * thick + lower - upper),
      );
    }
  }
  return { scale: height / (bottom - top), middle: (top + bottom) / 2, thinnest };
}

// Thicker veils take more room, which makes the shape smaller, which asks for thicker veils: this many
// turns are enough for the lowest wave on the narrowest screen.
const FITS = 12;

// The largest a wave can be drawn in a size on screen without ever leaving it, whatever the moment.
// `all` are the shapes it goes between.
export function sheetFor(size: Size, all: readonly WaveShares[]): WaveSheet {
  const point = size.width / WAVE_WIDTH;
  const height = size.height / point;
  const least = THINNEST_ON_SCREEN / point;
  let found = fit(height, all, THINNEST);
  for (let turn = 0; turn < FITS; turn += 1) {
    found = fit(height, all, Math.max(THINNEST, least / found.scale));
  }
  return { ...found, height, least };
}

type Edges = readonly [Height, Height];

// The two edges of a veil at one place, without a tap.
function edgesAt(
  veil: Veil,
  x: number,
  { time, swell, body, swellSlope, bodySlope, length: longer }: WavePlace,
  { scale, middle, thinnest }: WaveSheet,
): Edges {
  'worklet';
  const { place, thick, high, speed, start } = veil;
  const length = veil.length * longer;
  const swelling = x / length + time * speed + start;
  const ripple = x / RIPPLE.length + time * RIPPLE.speed + veil.ripple;
  const upperSwell = high * Math.sin(swelling) + RIPPLE.high * Math.sin(ripple);
  const upper = swell * upperSwell;
  const upperSlope =
    swell *
      ((high / length) * Math.cos(swelling) + (RIPPLE.high / RIPPLE.length) * Math.cos(ripple)) +
    swellSlope * upperSwell;

  const lowerLength = length * LOWER.length;
  const lowerSwelling = x / lowerLength + time * speed * LOWER.speed + start + LOWER.later;
  const lowerSwell = LOWER.high * high * Math.sin(lowerSwelling);
  const lower = swell * lowerSwell;
  const lowerSlope =
    ((swell * LOWER.high * high) / lowerLength) * Math.cos(lowerSwelling) + swellSlope * lowerSwell;

  // Where the edges would cross, they come near and part again instead.
  const apart = body * thick + lower - upper;
  const thickness = Math.hypot(apart, thinnest);
  const thicknessSlope = (apart * (bodySlope * thick + lowerSlope - upperSlope)) / thickness;
  const center = body * place + (upper + lower) / 2 - middle;
  const centerSlope = bodySlope * place + (upperSlope + lowerSlope) / 2;
  return [
    [scale * (center - thickness / 2), scale * (centerSlope - thicknessSlope / 2)],
    [scale * (center + thickness / 2), scale * (centerSlope + thicknessSlope / 2)],
  ];
}

// How far a tap parts the edges over it from the ones under it, in points, and how many points it
// takes to go from one side to the other. Both for a scale of 1. Taps in the same place add up to
// PARTED_MOST at most, so that no veil is crushed against the edge of the drawing.
const PARTED = 30;
const PARTED_MOST = 50;
const PARTED_EDGE = 26;
// The opening then runs to both sides, in points a second.
const RUNS = 165;
const RUNS_AFTER = 0.1;
// How wide it is, squared.
const REACH_SQUARED = 2_300;

// How far a tap pushes the edges at a distance from the left: one bump that parts in two. Divided by
// what the two add up to at first, so that they leave from a single one without a kink.
function pushAt(x: number, tap: WaveTap): Height {
  'worklet';
  const run = RUNS * Math.max(0, tap.age - RUNS_AFTER);
  const right = x - tap.x - run;
  const left = x - tap.x + run;
  const toRight = Math.exp(-(right * right) / REACH_SQUARED);
  const toLeft = Math.exp(-(left * left) / REACH_SQUARED);
  const size = (PARTED * tapDepth(tap)) / (1 + Math.exp((-4 * run * run) / REACH_SQUARED));
  return [
    size * (toRight + toLeft),
    (-2 * size * (right * toRight + left * toLeft)) / REACH_SQUARED,
  ];
}

type Push = { readonly y: number; readonly far: number; readonly slope: number };

function part([y, slope]: Height, pushes: readonly Push[], { height, scale }: WaveSheet): Height {
  'worklet';
  if (pushes.length === 0) return [y, slope];
  const edge = PARTED_EDGE * scale;
  let sum = 0;
  let sumSlope = 0;
  for (const push of pushes) {
    const side = Math.tanh((y - push.y) / edge);
    sum += push.far * side;
    sumSlope += push.slope * side + (push.far * (1 - side * side) * slope) / edge;
  }
  const share = Math.tanh(sum / PARTED_MOST);
  const far = scale * PARTED_MOST * share;
  const farSlope = scale * (1 - share * share) * sumSlope;

  // A push moves an edge less and less as it nears the top or the bottom of the drawing. Written this
  // way, none goes out, however hard it is pushed, and none passes another.
  const room = height / 2;
  const at = y / room;
  const by = Math.tanh(far / room);
  const over = 1 + at * by;
  return [
    (room * (at + by)) / over,
    ((1 - by * by) * (slope + (1 - at * at) * farSlope)) / (over * over),
  ];
}

// A veil whose edges a tap has moved. One that is pressed against the top or the bottom of the drawing
// gets thinner, but never under the least: what it has over it shrinks as much as the veil does.
function partVeil([over, under]: Edges, pushes: readonly Push[], sheet: WaveSheet): Edges {
  'worklet';
  if (pushes.length === 0) return [over, under];
  const [upper, upperSlope] = part(over, pushes, sheet);
  const [lower, lowerSlope] = part(under, pushes, sheet);
  const usual = under[0] - over[0];
  const now = lower - upper;
  const nowSlope = lowerSlope - upperSlope;
  const share = now / usual;
  const shareSlope = (nowSlope - share * (under[1] - over[1])) / usual;
  const squared = sheet.least ** 2;
  const thick = Math.sqrt(now ** 2 + squared * (1 - share ** 2));
  const more = thick - now;
  const moreSlope = (now * nowSlope - squared * share * shareSlope) / thick - nowSlope;

  // The edge that is close to the top or the bottom keeps its place, and the other one moves away.
  const room = sheet.height / 2;
  const up = (1 + upper / room) / 2;
  const down = (1 - lower / room) / 2;
  return [
    [upper - more * up, upperSlope - moreSlope * up - (more * upperSlope) / (2 * room)],
    [lower + more * down, lowerSlope + moreSlope * down - (more * lowerSlope) / (2 * room)],
  ];
}

// One closed path for each veil, from the back to the front, for a wave that has a shape of its own at
// each of the stops, from the left.
export function bentWavePaths(
  sheet: WaveSheet,
  places: readonly WavePlace[],
  taps: readonly WaveTap[] = [],
): readonly string[] {
  'worklet';
  const pushes = edgeStops.map((x) =>
    taps.map((tap) => {
      const [far, slope] = pushAt(x, tap);
      return { y: tap.y, far, slope };
    }),
  );
  return VEILS.map((veil) =>
    veilPath(
      places.map((place, stop) =>
        partVeil(edgesAt(veil, edgeStops[stop] ?? 0, place, sheet), pushes[stop] ?? [], sheet),
      ),
      sheet.height,
    ),
  );
}

// The same for a wave that is the same from one side to the other.
export function wavePaths(
  sheet: WaveSheet,
  shape: WaveShape,
  taps: readonly WaveTap[],
): readonly string[] {
  'worklet';
  const everywhere = { ...shape, swellSlope: 0, bodySlope: 0, length: 1 };
  return bentWavePaths(
    sheet,
    edgeStops.map(() => everywhere),
    taps,
  );
}
