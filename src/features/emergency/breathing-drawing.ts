import { spacing } from '@/ui/theme';

// The breathing flower: one outline with eight rounded petals, filled again and again from the
// outside in, each time a little smaller, lighter and turned back. The fills lie so close that they
// read as a shade. The numbers are those of the mock-up, in tenths of its unit
// (docs/decisions/0070-lines-that-move.md).

const LOBES = 8;

// From the center to the hollow between two petals, then on to the tip of one.
const HOLLOW = 860;
const PETAL = 440;
const TIP = HOLLOW + PETAL;
// How long the tip stays round: over 1, it would be pointed.
const ROUNDNESS = 0.9;

// The side of the square that holds the outline, whose center is on 0,0. It leaves an edge around the
// tips, so that the image never cuts them.
export const OUTLINE_BOX = 2 * (TIP + 10);

// Inside the square of the flower, whose sides the tips would nearly touch at size 1.
const REACH = TIP / 1290;

// Curves for each petal: enough for the outline to be about a thousandth away from the true one.
const CURVES = 8;

function radiusAt(angle: number): number {
  return HOLLOW + PETAL * ((1 + Math.cos(LOBES * angle)) / 2) ** ROUNDNESS;
}

// Clockwise from the top.
function pointAt(angle: number): readonly [x: number, y: number] {
  const radius = radiusAt(angle);
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}

const STEP = (2 * Math.PI) / (LOBES * CURVES);
const NEAR = 1e-4;

// A third of the way that the outline goes in a step, at the speed it has at this angle: from there to
// the point that pulls the curve.
function pull(angle: number): readonly [x: number, y: number] {
  const [before, after] = [pointAt(angle - NEAR), pointAt(angle + NEAR)];
  const share = STEP / (3 * 2 * NEAR);
  return [(after[0] - before[0]) * share, (after[1] - before[1]) * share];
}

function outline(): string {
  const [startX, startY] = pointAt(0);
  let path = `M${startX.toFixed(1)} ${startY.toFixed(1)}`;
  for (let curve = 0; curve < LOBES * CURVES; curve += 1) {
    const [from, to] = [curve * STEP, (curve + 1) * STEP];
    const [[x1, y1], [x2, y2]] = [pointAt(from), pointAt(to)];
    const [[outX, outY], [inX, inY]] = [pull(from), pull(to)];
    const points = [x1 + outX, y1 + outY, x2 - inX, y2 - inY, x2, y2];
    path += `C${points.map((value) => value.toFixed(1)).join(' ')}`;
  }
  return `${path}Z`;
}

export const OUTLINE = outline();

// The size of the innermost fill, which never changes, and of the outermost one, for a flower from 0,
// closed, to 1, open.
const INNER = 0.62;
const CLOSED = 0.78;
const OPEN = 0.96;
export const outerSize = (open: number) => CLOSED + (OPEN - CLOSED) * open;

// From the innermost fill to the outermost one, in radians.
const twist = (open: number) => (0.85 * 4.01 * (0.31 + 0.32 * open)) / LOBES;

// Turned back evenly, as in the mock-up, the fills would stick out of the outline on one side of each
// petal, by a point and a half once open: a light line along the shade. The outer ones are turned back a
// little less.
const lessTurned = (open: number) => 0.05 + 0.17 * open;

// How far the outermost one is turned.
export const outerTurn = (open: number) => 0.14 * open + twist(open) / 2;

// The shade is wider once open. With fewer fills, their edges show as bands on the largest flower.
const CLOSED_FILLS = 24;
const OPEN_FILLS = 36;

export type Fill = {
  // From 0 for the innermost one, in the color of the heart of the petals, to 1.
  readonly share: number;
  // As a matrix, from the outline.
  readonly transform: [number, number, number, number, number, number];
};

// The fills of a flower that stays as open as that, from the outermost one, which has the size of the
// outline and is not turned.
export function petalFills(open: number): readonly Fill[] {
  const count = Math.round(CLOSED_FILLS + (OPEN_FILLS - CLOSED_FILLS) * open);
  return Array.from({ length: count }, (_, index) => {
    const share = 1 - index / (count - 1);
    const size = (INNER + (outerSize(open) - INNER) * share) / outerSize(open);
    const angle = -(1 - share) * (1 - lessTurned(open) * share) * twist(open);
    const [cos, sin] = [size * Math.cos(angle), size * Math.sin(angle)];
    return { share, transform: [cos, sin, -sin, cos, 0, 0] };
  });
}

// How steep the shade is, from the edge of the petals inward.
const steepness = (open: number) => outerSize(open) / (outerSize(open) - INNER);

// Two images make every flower in between: the open one, and the closed one over it. Both have the same
// outline once at the same size, and this much of the closed one gives the shade of the flower.
export function closedShare(open: number): number {
  return (steepness(open) - steepness(1)) / (steepness(0) - steepness(1));
}

// The side of the image of the outline at size 1, for a flower whose square has this side.
export const imageSize = (flower: number) => (flower * OUTLINE_BOX * REACH) / (2 * TIP);

// From the center to the tips of the petals, in shares of the side.
export const reachOf = (open: number) => (outerSize(open) * REACH) / 2;

// At rest between two breaths.
export const CLOSED_REACH = reachOf(0);

// The heart, a disk in the color of the screen, in shares of the side of the flower.
const HEART = 108 / 258;

// The least of it, for the longest phase name to stay 12 points away from the petals at every moment,
// with the seconds under it (test/breathing-fit.test.ts measures it). It grows with that name, whose
// scale is capped.
const LEAST_HEART = 128;
const HEART_GROWTH = 80;

const leastHeart = (textScale: number) => LEAST_HEART + HEART_GROWTH * Math.max(0, textScale - 1);

// Its width, which does not change as the flower opens.
export function heartSize(flower: number, textScale: number): number {
  return Math.max(Math.round(HEART * flower), leastHeart(textScale));
}

const LARGEST = 315;

// What the urge screen shows beside the flower without scrolling, at the default text size: the
// header, the line and the rhythm over the flower, a plan of three lines, the quick buttons and the
// exits.
const AROUND = 438;

// The least of the petals that shows on each side of the heart, once they are closed.
const PETALS_LEFT = 20;

// The smallest flower that leaves them, at this scale of the phase name.
export const leastFlower = (textScale: number) =>
  Math.ceil((leastHeart(textScale) / 2 + PETALS_LEFT) / CLOSED_REACH);

// Across the screen, up to the size of the boards, and lower on a low screen, so that breathing, the
// plan, the help and the exits show together. `height` is the one inside the padding of the screen.
export function flowerSize(windowWidth: number, height: number, textScale: number): number {
  const widest = Math.min(LARGEST, windowWidth - 2 * spacing.screen);
  return Math.min(widest, Math.max(leastFlower(textScale), Math.floor(height - AROUND)));
}
