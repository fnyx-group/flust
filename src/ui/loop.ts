// The drawing of the welcome screen, of the empty journal and of a few states: one ellipse, drawn
// again and again as its center goes once around a closed path and it makes half a turn, so that the
// last one falls on the first.

// The drawing lies in a square of this side, centered on 0,0. The coordinates are written as whole
// numbers, ten to a unit of the mock-ups.
export const LOOP_BOX = 2620;

export const LOOP_LINES = 72;

// How the one of the welcome screen moves: by this many degrees on each side, and smaller by this
// share at most. It stays in the square.
export const LOOP_TURN = 8;
export const LOOP_SHRINK = 0.06;

export type Loop = {
  // How far the center goes on each side, across then up and down.
  readonly reach: readonly [number, number];
  // How many times it swings across, then up and down, while the ellipse makes its half turn.
  readonly swings: readonly [number, number];
  // The two radii of the ellipse, in place of those of the first two loops.
  readonly radii?: Radii;
};

// They change a little on the way round.
type Radii = { readonly long: Radius; readonly short: Radius };
type Radius = { readonly middle: number; readonly change: number };

// A knot, with the first ellipse at its right.
export const WELCOME_LOOP: Loop = { reach: [540, 380], swings: [1, 2] };
// A shell, open at the bottom.
export const JOURNAL_LOOP: Loop = { reach: [460, 550], swings: [2, 1] };
// A ring, open around what stands in its center, for a screen that is not there.
export const OPEN_RING: Loop = {
  reach: [330, 330],
  swings: [1, 1],
  radii: { long: { middle: 850, change: 40 }, short: { middle: 800, change: 40 } },
};
// A ring that is nearly closed, for the time that data takes to go or to come back.
export const FULL_RING: Loop = {
  reach: [590, 590],
  swings: [1, 1],
  radii: { long: { middle: 700, change: 40 }, short: { middle: 640, change: 40 } },
};

const RADII: Radii = { long: { middle: 690, change: 70 }, short: { middle: 350, change: 90 } };

const FIRST_TURN = 30;
const HALF_TURN = 180;

export type LoopLine = {
  readonly center: readonly [number, number];
  readonly radii: readonly [number, number];
  // In degrees.
  readonly turn: number;
};

export function loopLine({ reach, swings, radii = RADII }: Loop, line: number): LoopLine {
  const { long, short } = radii;
  const share = line / (LOOP_LINES - 1);
  const angle = share * 2 * Math.PI;
  return {
    center: [reach[0] * Math.cos(swings[0] * angle), reach[1] * Math.sin(swings[1] * angle)],
    radii: [
      long.middle + long.change * Math.cos(angle),
      short.middle + short.change * Math.sin(angle),
    ],
    turn: FIRST_TURN + HALF_TURN * share,
  };
}

// Every ellipse in one path, which is one element to draw whatever their number: each is two arcs,
// from one end of its long axis to the other and back.
export function loopPath(loop: Loop): string {
  let path = '';
  for (let line = 0; line < LOOP_LINES; line += 1) {
    const { center, radii, turn } = loopLine(loop, line);
    const angle = (turn * Math.PI) / 180;
    const across = radii[0] * Math.cos(angle);
    const down = radii[0] * Math.sin(angle);
    const start = `${Math.round(center[0] + across)} ${Math.round(center[1] + down)}`;
    const end = `${Math.round(center[0] - across)} ${Math.round(center[1] - down)}`;
    const arc = `A${Math.round(radii[0])} ${Math.round(radii[1])} ${Math.round(turn)} 0 1`;
    path += `M${start}${arc} ${end}${arc} ${start}Z`;
  }
  return path;
}
