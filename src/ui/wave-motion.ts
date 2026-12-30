import type { WavePress, WaveShape } from '@/ui/wave';
import { crestAt, LEAST_PRESS, NO_PRESS, WAVE_WIDTH, waveReach } from '@/ui/wave';

// How a wave moves from one drawing to the next, and when it rests. Worklets: they run between two
// drawings, off the JavaScript thread.

// How long a wave goes on by itself once it is in view or once the last finger has left it. It then
// slows down and rests, and draws nothing more. Most phones have turned their screen off by then
// (docs/decisions/0070-lines-that-move.md).
export const WAVE_AWAKE_SECONDS = 60;

// In seconds: the shorter, the quicker it gets there. The lines part in a moment, and take three
// times as long to close.
const GAINS_SPEED = 1.5;
const FOLLOWS_FINGER = 0.07;
const PARTS = 1 / 7;
const CLOSES = 1 / 2.2;

// Slower than this, in shares of its own speed, nothing is seen to move.
const LEAST_PACE = 0.01;

export type WaveMotion = {
  // The seconds it has moved for, at its full speed. The shape depends on nothing else.
  readonly moved: number;
  // Its speed, from 0 at rest to 1.
  readonly pace: number;
  // The seconds left before it slows down.
  readonly awake: number;
  readonly press: WavePress;
};

// Where the finger is, while there is one.
export type Finger = { readonly x: number; readonly y: number } | null;

// How much of a distance is left after some seconds, for a move that slows down as it arrives: it
// never goes past its end, so nothing bounces.
function left(seconds: number, quickness: number): number {
  'worklet';
  return Math.exp(-seconds / quickness);
}

function follow(press: WavePress, finger: Finger, seconds: number): WavePress {
  'worklet';
  if (finger === null) return { ...press, depth: press.depth * left(seconds, CLOSES) };
  const depth = 1 - (1 - press.depth) * left(seconds, PARTS);
  // The lines still closed part where the finger is. Open ones go there.
  if (press.depth <= LEAST_PRESS) return { ...finger, depth };
  const behind = left(seconds, FOLLOWS_FINGER);
  return {
    x: finger.x + (press.x - finger.x) * behind,
    y: finger.y + (press.y - finger.y) * behind,
    depth,
  };
}

export function nextWave(motion: WaveMotion, finger: Finger, seconds: number): WaveMotion {
  'worklet';
  const awake = finger === null ? Math.max(0, motion.awake - seconds) : WAVE_AWAKE_SECONDS;
  const target = awake > 0 ? 1 : 0;
  const pace = target + (motion.pace - target) * left(seconds, GAINS_SPEED);
  return {
    moved: motion.moved + pace * seconds,
    pace,
    awake,
    press: follow(motion.press, finger, seconds),
  };
}

export function isAtRest({ pace, awake, press }: WaveMotion): boolean {
  'worklet';
  return awake === 0 && pace < LEAST_PACE && press.depth <= LEAST_PRESS;
}

const TURN = 2 * Math.PI;

// The curve goes this far on each side of its middle, in points, at the highest moment of the home
// wave.
const HOME_HIGHEST = 117;

// In a lower drawing, the wave is lower. To take more of its height, it is drawn up to this much larger
// at its lowest moments, and no larger at its highest ones, which already reach the edges.
const MOST_GAIN = 1.35;
const GAIN_EDGE = 6;

function gainAt(high: number, room: number, shape: Pick<WaveShape, 'angle' | 'fan'>): number {
  'worklet';
  const gain = Math.min(MOST_GAIN, HOME_HIGHEST / room);
  if (gain <= 1) return 1;
  const taken = (high * waveReach(shape)) / HOME_HIGHEST;
  return gain / (1 + (gain ** GAIN_EDGE - 1) * taken ** GAIN_EDGE) ** (1 / GAIN_EDGE);
}

// The wave of home, for a drawing with this much room on each side of its middle. Four slow periods
// that share no multiple anyone could wait for: it never comes back to the same movement.
export function homeWave(moved: number, room: number): WaveShape {
  'worklet';
  const high = 1.12 + 0.13 * Math.sin((moved * TURN) / 17);
  const shape = {
    angle: (moved * TURN) / 9 + 0.7 * Math.sin((moved * TURN) / 23),
    fan: 1.25 + 0.3 * Math.sin((moved * TURN) / 31),
  };
  const rise = (gainAt(high, room, shape) * high * room) / HOME_HIGHEST;
  return { ...shape, rise, calm: 0 };
}

// The wave of the lock screen is the one of home, slower, from the shape it has in the mock-up.
const LOCK_STARTS = 3.7;
const LOCK_PACE = 0.6;

export function lockWave(moved: number, room: number): WaveShape {
  'worklet';
  return homeWave(LOCK_STARTS + LOCK_PACE * moved, room);
}

// How long a wave that arrives agitated takes to calm down, in seconds.
export const SETTLES_SECONDS = 6.5;

// Its height in the mock-up, in points: the lines are as high as the room allows.
const SETTLING_HEIGHT = 340;

// A wave that arrives high and quick, and ends in nearly parallel lines that drift slowly.
export function settlingWave(moved: number, height: number): WaveShape {
  'worklet';
  const share = Math.min(1, moved / SETTLES_SECONDS);
  const settled = share * share * (3 - 2 * share);
  // The angle goes 2.94 radians a second at first and 0.34 at the end: this is where that leads.
  const quick = 2.6 * SETTLES_SECONDS * (share - share ** 3 + share ** 4 / 2);
  return {
    angle: 0.34 * moved + quick,
    fan: 1.9 - 0.9 * settled,
    rise: ((1.75 - 0.9 * settled) * height) / SETTLING_HEIGHT,
    calm: 0.94 * settled,
  };
}

// The wave of "Surfer l'envie" (docs/decisions/0074-more-ways-through-an-urge.md). A ball rides it:
// `rise` is how high the wave goes, on its way to the one that was asked for, `heading` is where the
// ball goes, `x` and `y` where it is, `y` across from the middle of the wave.
export type RideMotion = WaveMotion & {
  readonly rise: number;
  readonly heading: number;
  readonly x: number;
  readonly y: number;
};

// The ball stays this far from the edges.
export const RIDE_MARGIN = 16;

// In seconds, as above.
const CHANGES_RISE = 1 / 3;
const STEERS = 1 / 9;
const DRIFTS = 1 / 0.7;
const FOLLOWS_CREST = 0.047;

// Nothing is seen to move under these distances.
const LEAST_RISE = 0.004;
const LEAST_STEP = 0.5;

const RIDE_TURN = TURN / 8;

export function ridingWave(moved: number, rise: number): WaveShape {
  'worklet';
  return { angle: moved * RIDE_TURN, fan: 1.3, rise, calm: 0 };
}

// The ball put down on a wave that does not move, or before it does.
export function onTheCrest(moved: number, rise: number, x: number): RideMotion {
  'worklet';
  return {
    moved,
    pace: 0,
    awake: WAVE_AWAKE_SECONDS,
    press: NO_PRESS,
    rise,
    heading: x,
    x,
    y: crestAt(ridingWave(moved, rise), x),
  };
}

// Without a finger, the ball goes slowly from one side to the other. `finger` is where it is held,
// from the left edge.
export function nextRide(
  ride: RideMotion,
  finger: number | null,
  rise: number,
  seconds: number,
): RideMotion {
  'worklet';
  // The lines do not part under this finger, which only says where to go.
  const held = finger === null ? null : { x: finger, y: 0 };
  const wave = { ...nextWave(ride, held, seconds), press: NO_PRESS };
  const reached = rise + (ride.rise - rise) * left(seconds, CHANGES_RISE);
  const aside = WAVE_WIDTH / 2 + 90 * Math.sin((wave.moved * RIDE_TURN) / 3);
  const heading = finger ?? aside + (ride.heading - aside) * left(seconds, DRIFTS);
  const x = heading + (ride.x - heading) * left(seconds, STEERS);
  const crest = crestAt(ridingWave(wave.moved, reached), x);
  return {
    ...wave,
    rise: reached,
    heading,
    x,
    y: crest + (ride.y - crest) * left(seconds, FOLLOWS_CREST),
  };
}

export function isRideAtRest(ride: RideMotion, rise: number): boolean {
  'worklet';
  return (
    isAtRest(ride) &&
    Math.abs(ride.rise - rise) < LEAST_RISE &&
    Math.abs(ride.x - ride.heading) < LEAST_STEP
  );
}
