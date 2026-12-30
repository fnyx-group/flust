import { Easing } from 'react-native';

// The motion of every drawing of flust: three durations and two curves (docs/design/design-system.md,
// Motion). The native driver plays what moves a still image, and the functions for it only prepare
// numbers, once. Lines that move are drawn again instead (docs/decisions/0070-lines-that-move.md).

export const durations = {
  // A text that appears.
  fade: 400,
  // A drawing that opens once.
  open: 1_200,
  // One turn of a movement that repeats.
  swell: 14_000,
} as const;

// The time between two drawings of lines that move, in seconds. The quickest points of the wave
// of home go by about a point and a half in between. What goes faster takes the second one.
export const SLOW_DRAWING = 1 / 30;
export const FAST_DRAWING = 1 / 60;

type Curve = (time: number) => number;

export const curves = {
  // For what arrives: quick at first, then slower and slower, never past its end.
  out: Easing.out(Easing.cubic),
  // For what goes and comes back.
  inOut: (time) => (1 - Math.cos(Math.PI * time)) / 2,
} as const satisfies Record<string, Curve>;

// The rest of a curve once a share of its time is gone, so that a movement taken up in the middle goes
// on at the speed it would have had.
export function restOf(curve: Curve, gone: number): Curve {
  const reached = curve(gone);
  return (time) => (curve(gone + (1 - gone) * time) - reached) / (1 - reached);
}

// A long movement at a constant speed, which it takes a share of the time to reach and as long to
// leave, along the ease in and out: from rest to rest, without a jolt.
export function cruise(settle: number): Curve {
  const speeding = (time: number) => {
    const share = time / settle;
    return (settle * (share - Math.sin(Math.PI * share) / Math.PI)) / 2;
  };
  const whole = 1 - settle;
  return (time) => {
    if (time < settle) return speeding(time) / whole;
    if (time > 1 - settle) return 1 - speeding(1 - time) / whole;
    return (time - settle / 2) / whole;
  };
}

// The native driver goes in straight lines between the values it is given: enough of them make a
// curve. What the functions below return is for `interpolate`.
const EASED_STEPS = 24;
const TURN_STEPS = 48;

type Range<Output> = {
  readonly inputRange: number[];
  readonly outputRange: Output[];
  readonly extrapolate: 'clamp';
};

function sampled(steps: number, at: (share: number) => readonly [number, number]): Range<number> {
  const points = Array.from({ length: steps + 1 }, (_, step) => at(step / steps));
  return {
    inputRange: points.map(([input]) => input),
    outputRange: points.map(([, output]) => output),
    extrapolate: 'clamp',
  };
}

// One part of a movement that a single value drives from 0 to 1 at a constant speed: `start` and
// `end` are shares of its time. Parts that follow one another then need no timer.
export function eased(
  { start, end }: { start: number; end: number },
  [from, to]: readonly [number, number],
): Range<number> {
  return sampled(EASED_STEPS, (share) => [
    start + (end - start) * share,
    from + (to - from) * curves.out(share),
  ]);
}

// One turn of a movement that repeats, for a value that goes from 0 to 1. `at` gets the angle, from 0
// to a full circle, and must come back to where it started.
export function turning(at: (angle: number) => number): Range<number> {
  return sampled(TURN_STEPS, (share) => [share, at(2 * Math.PI * share)]);
}

export function inDegrees(range: Range<number>): Range<string> {
  return { ...range, outputRange: range.outputRange.map((degrees) => `${degrees.toFixed(3)}deg`) };
}
