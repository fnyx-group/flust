// The drawing of a wave: a sheet of lines from edge to edge, each one a little further along the same
// curve. The path is computed again for each drawing, off the JavaScript thread, so everything here
// that takes part in it is a worklet.

// The width of the screen in the drawing, in points, whatever the one of the phone.
export const WAVE_WIDTH = 390;

// The coordinates are written as whole numbers, ten to a point.
export const WAVE_UNIT = 10;

const FEWEST_LINES = 20;
const MOST_LINES = 50;
const RANKS_TO_MOST = 6;

// Lines closer than this melt into a flat shape: a low wave has fewer of them.
const POINTS_PER_LINE = 3;

// The sheet gets denser with each of the first six ranks. A rank is never lost, so a lapse never
// thins it out. It is a texture, not a measure: the numbers around it say the days. `height` is the
// one it has on screen, in points.
export function waveLines(unlockedRanks: number, height: number): number {
  const share = Math.min(1, unlockedRanks / RANKS_TO_MOST);
  const lines = FEWEST_LINES + Math.round((MOST_LINES - FEWEST_LINES) * share);
  return Math.min(lines, Math.max(FEWEST_LINES, Math.round(height / POINTS_PER_LINE)));
}

export type WaveSheet = {
  readonly lines: number;
  // Of the drawing, in points on a screen WAVE_WIDTH points wide. The wave is around its middle.
  readonly height: number;
};

// The wave at one moment.
export type WaveShape = {
  // Where the lines are in their movement, in radians: the same shape comes back after a full circle.
  readonly angle: number;
  // How far apart the movements of the first and of the last line are.
  readonly fan: number;
  // How high it goes, 1 for the curve as it is written below.
  readonly rise: number;
  // From 0, a wave, to 1, parallel lines that hardly move.
  readonly calm: number;
};

// A finger on the wave, in points from the left edge and from the middle. `depth` goes from 0,
// without a finger, to 1.
export type WavePress = { readonly x: number; readonly y: number; readonly depth: number };

export const NO_PRESS: WavePress = { x: WAVE_WIDTH / 2, y: 0, depth: 0 };

// Under this, a press moves nothing by as much as a fifth of a point.
export const LEAST_PRESS = 0.004;

type Point = readonly [x: number, y: number];

// How far a press parts the lines at most, and how far from it they feel it, in points. In a low
// drawing, they part by a fifth of its height: any further would push them out of it.
const PARTED = 36;
const PRESS_REACH = 65;
const PRESS_EDGE = 20;
// The whole wave gets lower by this share, since the bent lines go a little over the crests.
const PRESS_LOWERS = 0.05;

// Parallel lines take this share of the height, and keep a ripple of this many points.
const CALM_SPAN = 0.56;
const RIPPLE = 7;
const RIPPLE_LENGTH = 62;

// Even, so that both sides count the same.
const REACH_POWER = 12;

// Each line is two curves. A press or the ripple bends them in the middle, which takes more points.
const PIECES = { still: 1, calm: 2, pressed: 4 } as const;

// One line of the wave, by the points of its two curves. Across the wave, they are counted from its
// middle.
function lineAt(
  share: number,
  { angle, fan }: Pick<WaveShape, 'angle' | 'fan'>,
  rise: number,
): readonly [Point, Point, Point, Point, Point, Point, Point] {
  'worklet';
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const own = angle + 1.6 * fan * share;
  const ownSin = Math.sin(own);
  const ownCos = Math.cos(own);
  const reach: Point = [
    105 + 26 * cos,
    rise * (111 - 155 * share + 19 * Math.sin(2 * angle + 0.8 * share)),
  ];
  const half: Point = [191 + 22 * sin, rise * (23 * share + 14 * Math.sin(angle + 2.6 * share))];
  return [
    [-14, rise * (15 + 35 * share + 11 * ownSin)],
    [51 + 23 * ownSin, rise * (-13 - 110 * share + 31 * ownCos)],
    reach,
    half,
    // The second curve goes on from the first one without a corner.
    [2 * half[0] - reach[0], 2 * half[1] - reach[1]],
    [323 - 14 * cos, rise * (-66 + 144 * share + 23 * ownCos)],
    [411, rise * (-43 * share + 22 * ownSin)],
  ];
}

// How far from its middle a wave with a rise of 1 goes at one moment, in points. The highest crest
// counts the most and the others a little, so that this changes smoothly when another one takes over.
export function waveReach(shape: Pick<WaveShape, 'angle' | 'fan'>): number {
  'worklet';
  let sum = 0;
  for (let line = 0; line <= 4; line += 1) {
    const [start, leave, reach, half, goOn, arrive, end] = lineAt(line / 4, shape, 1);
    for (let time = 0.2; time < 0.9; time += 0.1) {
      const rest = 1 - time;
      const [a, b, c, d] = [rest ** 3, 3 * rest * rest * time, 3 * rest * time * time, time ** 3];
      sum += (a * start[1] + b * leave[1] + c * reach[1] + d * half[1]) ** REACH_POWER;
      sum += (a * half[1] + b * goOn[1] + c * arrive[1] + d * end[1]) ** REACH_POWER;
    }
  }
  return sum ** (1 / REACH_POWER);
}

// Every line in one path, which is one element to draw whatever their number. The lines start and end
// outside the screen.
export function wavePath({ lines, height }: WaveSheet, shape: WaveShape, press: WavePress): string {
  'worklet';
  const { calm, angle } = shape;
  const middle = height / 2;
  const rise = shape.rise * (1 - calm) * (1 - PRESS_LOWERS * press.depth);
  const pressed = press.depth > LEAST_PRESS;
  const pieces = pressed ? PIECES.pressed : calm > 0 ? PIECES.calm : PIECES.still;
  const parted = press.depth * Math.min(PARTED, height / 5);

  // Where a point of a line goes once the ripple and the finger have moved it.
  const place = (x: number, across: number, share: number): string => {
    let y = across;
    if (calm > 0) {
      const flat = (share - 0.5) * CALM_SPAN * height;
      y += calm * (flat + RIPPLE * Math.sin(x / RIPPLE_LENGTH + angle + 1.4 * share));
    }
    if (pressed) {
      // Nothing moves at the edges of the drawing, so that no line is pushed out of it.
      const room = Math.max(0, 1 - (y / middle) ** 2);
      const near = Math.exp(-(((x - press.x) / PRESS_REACH) ** 2));
      y += parted * room * near * Math.tanh((y - press.y) / PRESS_EDGE);
    }
    return `${Math.round(x * WAVE_UNIT)} ${Math.round((middle + y) * WAVE_UNIT)}`;
  };

  // One curve, in pieces, from where the path is.
  const curve = (
    [ax, ay]: Point,
    [bx, by]: Point,
    [cx, cy]: Point,
    [dx, dy]: Point,
    share: number,
  ): string => {
    let drawn = '';
    for (let piece = 1; piece <= pieces; piece += 1) {
      const time = piece / pieces;
      const rest = 1 - time;
      const a = rest * rest;
      const b = 2 * time * rest;
      const c = time * time;
      const x = a * (rest * ax + 3 * time * bx) + c * (3 * rest * cx + time * dx);
      const y = a * (rest * ay + 3 * time * by) + c * (3 * rest * cy + time * dy);
      // The last control point of the piece is this far before its end.
      const back = (a * (bx - ax) + b * (cx - bx) + c * (dx - cx)) / pieces;
      const up = (a * (by - ay) + b * (cy - by) + c * (dy - cy)) / pieces;
      drawn += `S${place(x - back, y - up, share)} ${place(x, y, share)}`;
    }
    return drawn;
  };

  let path = '';
  for (let line = 0; line < lines; line += 1) {
    const share = lines === 1 ? 0 : line / (lines - 1);
    const [start, leave, reach, half, goOn, arrive, end] = lineAt(share, shape, rise);

    const first = place(
      start[0] + (leave[0] - start[0]) / pieces,
      start[1] + (leave[1] - start[1]) / pieces,
      share,
    );
    // S takes its first control point from the piece before: only the first one gives it.
    path += `M${place(start[0], start[1], share)}C${first} `;
    path += curve(start, leave, reach, half, share).slice(1);
    path += curve(half, goOn, arrive, end, share);
  }
  return path;
}

// Halves of a curve: enough to find a place to a fifth of a point.
const HALVINGS = 10;
// The lines next to one another are nearly at the same height: a few of them find the top of all.
const CREST_LINES = 12;

// How high a curve is at a distance from the left edge. The points of a line always go to the right.
function heightAt(x: number, [ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point, [dx, dy]: Point) {
  'worklet';
  const at = (time: number, a: number, b: number, c: number, d: number) => {
    const rest = 1 - time;
    return rest * rest * (rest * a + 3 * time * b) + time * time * (3 * rest * c + time * d);
  };
  let from = 0;
  let to = 1;
  for (let halving = 0; halving < HALVINGS; halving += 1) {
    const time = (from + to) / 2;
    if (at(time, ax, bx, cx, dx) < x) from = time;
    else to = time;
  }
  return at((from + to) / 2, ay, by, cy, dy);
}

// The top of the wave at a distance from the left edge, across from its middle: where something rides
// it. For a wave without calm nor finger.
export function crestAt(shape: WaveShape, x: number): number {
  'worklet';
  let top = Infinity;
  for (let line = 0; line < CREST_LINES; line += 1) {
    const share = line / (CREST_LINES - 1);
    const [start, leave, reach, half, goOn, arrive, end] = lineAt(share, shape, shape.rise);
    const across =
      x < half[0] ? heightAt(x, start, leave, reach, half) : heightAt(x, half, goOn, arrive, end);
    top = Math.min(top, across);
  }
  return top;
}
