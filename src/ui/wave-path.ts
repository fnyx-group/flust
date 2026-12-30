// How the edges of a veil become a path, whatever moves them. Worklets: a path is written again for each
// drawing, off the JavaScript thread.

// The width of the screen in the drawing, in points, whatever the one of the phone.
export const WAVE_WIDTH = 390;

// The coordinates are written as whole numbers, a hundred to a point: a slow edge moves by a tenth of
// a point between two drawings, and a coarser step would show as a tremble.
export const WAVE_UNIT = 100;

// Of a drawing, on screen, in points.
export type Size = { readonly width: number; readonly height: number };

// A height, down from the middle of the drawing, and how much it changes in a point to the right.
export type Height = readonly [number, number];

// An edge has this many pieces: each is a curve that is right at both ends, in its height and its
// slope.
const PIECES = 16;
// The veils start and end this far outside of the screen.
const OUTSIDE = 8;
const PIECE = (WAVE_WIDTH + 2 * OUTSIDE) / PIECES;

// Where the pieces meet, from the left.
export const edgeStops: readonly number[] = Array.from(
  { length: PIECES + 1 },
  (_, stop) => stop * PIECE - OUTSIDE,
);

function drawEdge(heights: readonly Height[], middle: number, toRight: boolean): string {
  'worklet';
  const number = (value: number) => Math.round(value * WAVE_UNIT);
  const third = (toRight ? PIECE : -PIECE) / 3;
  let path = '';
  for (let step = 0; step <= PIECES; step += 1) {
    const stop = toRight ? step : PIECES - step;
    const x = stop * PIECE - OUTSIDE;
    const [across, slope] = heights[stop] ?? [0, 0];
    const y = middle + across;
    if (step === 0) {
      path = `${number(x)} ${number(y)}C${number(x + third)} ${number(y + third * slope)} `;
    } else {
      // The pieces are as long as one another, so each starts as the last one ended: S says so without
      // the point.
      path += `${step === 1 ? '' : 'S'}${number(x - third)} ${number(y - third * slope)} ${number(x)} ${number(y)}`;
    }
  }
  return path;
}

// The closed path of a veil, from its upper and its lower edge at each of the stops.
export function veilPath(edges: readonly (readonly [Height, Height])[], height: number): string {
  'worklet';
  const upper = edges.map(([over]) => over);
  const lower = edges.map(([, under]) => under);
  return `M${drawEdge(upper, height / 2, true)}L${drawEdge(lower, height / 2, false)}Z`;
}
