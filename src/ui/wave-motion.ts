import { ballAt, rideSheetFor, type RideSheet } from '@/ui/ride-veils';
import type { WaveShape, WaveShares } from '@/ui/wave';
import { goOn, isStill, left, WAVE_AWAKE_SECONDS, type Going } from '@/ui/wave-life';
import { WAVE_WIDTH, type Size } from '@/ui/wave-path';

// The movement of each wave: its shape at any moment. Worklets: they run between two drawings, off the
// JavaScript thread.

// From one shape to another, `share` of the way.
function between(from: WaveShares, to: WaveShares, share: number): WaveShares {
  'worklet';
  return {
    swell: from.swell + (to.swell - from.swell) * share,
    body: from.body + (to.body - from.body) * share,
  };
}

// The wave of home, from the moment that its mock-up starts at.
const HOME_STARTS = 8;
export const HOME_SHARES = { swell: 1, body: 1 } as const;

export function homeWave(moved: number): WaveShape {
  'worklet';
  return { ...HOME_SHARES, time: HOME_STARTS + moved };
}

// The wave of the lock screen is the one of home, slower.
const LOCK_STARTS = 3.7;
const LOCK_PACE = 0.6;

export function lockWave(moved: number): WaveShape {
  'worklet';
  return { ...HOME_SHARES, time: LOCK_STARTS + LOCK_PACE * moved };
}

// How long a wave that arrives agitated takes to calm down, in seconds.
export const SETTLES_SECONDS = 6.5;

export const AGITATED_SHARES = { swell: 1.6, body: 0.8 } as const;
export const SETTLED_SHARES = { swell: 0.2, body: 1 } as const;

// How fast it goes, in seconds of the wave of home a second.
const ARRIVES_PACE = 2.8;
const DRIFTS_PACE = 0.6;

// A wave that arrives high and quick, and ends in nearly level veils that drift slowly.
export function settlingWave(moved: number): WaveShape {
  'worklet';
  const share = Math.min(1, moved / SETTLES_SECONDS);
  const settled = share * share * (3 - 2 * share);
  // Its speed goes from the first pace to the second one along the same ease: this is where that leads.
  const quick =
    (ARRIVES_PACE - DRIFTS_PACE) * SETTLES_SECONDS * (share - share ** 3 + share ** 4 / 2);
  return {
    ...between(AGITATED_SHARES, SETTLED_SHARES, settled),
    time: DRIFTS_PACE * moved + quick,
  };
}

// The wave of "Surfer l'envie" (docs/decisions/0074-more-ways-through-an-urge.md). A ball rides it:
// `rise` is how high the wave goes, on its way to the one that was asked for, `heading` is where the
// ball goes, `x` and `y` where its middle is, `y` down from the middle of the drawing.
export type RideMotion = Going & {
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

// Nothing is seen to move under these distances.
const LEAST_RISE = 0.004;
const LEAST_STEP = 0.5;

// The ball goes from one side to the other and back in 24 seconds.
const BALL_TURN = (2 * Math.PI) / 24;

const HIGHEST_RIDE = { swell: 1, body: 1 } as const;
const LOWEST_RIDE = { swell: 0, body: 0.35 } as const;

// One size for every number, so that the wave gets higher with it.
export function rideSheet(size: Size): RideSheet {
  return rideSheetFor(size, [LOWEST_RIDE, HIGHEST_RIDE]);
}

// `rise` goes from 0, level veils close to one another, to 1.
export function ridingWave(moved: number, rise: number): WaveShape {
  'worklet';
  return { ...between(LOWEST_RIDE, HIGHEST_RIDE, rise), time: moved };
}

type RidePlace = { readonly moved: number; readonly rise: number; readonly x: number };

// The ball put down on a wave that does not move, or before it does.
export function onTheCrest(place: RidePlace, sheet: RideSheet): RideMotion {
  'worklet';
  return {
    ...place,
    pace: 0,
    awake: WAVE_AWAKE_SECONDS,
    heading: place.x,
    y: ballAt(sheet, ridingWave(place.moved, place.rise), place.x),
  };
}

type RideAsked = {
  // Where the finger holds the ball, from the left edge. Without one, the ball goes slowly from one
  // side to the other.
  readonly finger: number | null;
  readonly rise: number;
  readonly sheet: RideSheet;
};

export function nextRide(
  ride: RideMotion,
  { finger, rise, sheet }: RideAsked,
  seconds: number,
): RideMotion {
  'worklet';
  const going = goOn(ride, seconds);
  const aside = WAVE_WIDTH / 2 + 90 * Math.sin(going.moved * BALL_TURN);
  const heading = finger ?? aside + (ride.heading - aside) * left(seconds, DRIFTS);
  const place = {
    moved: going.moved,
    rise: rise + (ride.rise - rise) * left(seconds, CHANGES_RISE),
    x: heading + (ride.x - heading) * left(seconds, STEERS),
  };
  return {
    ...place,
    pace: going.pace,
    // A finger keeps it going for as long as it stays, and a while after.
    awake: finger === null ? going.awake : WAVE_AWAKE_SECONDS,
    heading,
    y: ballAt(sheet, ridingWave(place.moved, place.rise), place.x),
  };
}

export function isRideAtRest(ride: RideMotion, rise: number): boolean {
  'worklet';
  return (
    isStill(ride) &&
    Math.abs(ride.rise - rise) < LEAST_RISE &&
    Math.abs(ride.x - ride.heading) < LEAST_STEP
  );
}
