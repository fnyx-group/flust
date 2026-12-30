// How long a wave moves for, and what a tap does to it, whatever its drawing. Worklets: they run
// between two drawings, off the JavaScript thread.

// How long a wave goes on by itself once it is in view or after the last tap on it. It then slows down
// and rests, and draws nothing more. Most phones have turned their screen off by then
// (docs/decisions/0070-lines-that-move.md).
export const WAVE_AWAKE_SECONDS = 60;

// In seconds: the shorter, the quicker it gets there.
const GAINS_SPEED = 1.5;

// Slower than this, in shares of its own speed, nothing is seen to move.
const LEAST_PACE = 0.01;

export type Going = {
  // The seconds it has moved for, at its full speed. The shape depends on nothing else.
  readonly moved: number;
  // Its speed, from 0 at rest to 1.
  readonly pace: number;
  // The seconds left before it slows down.
  readonly awake: number;
};

// A tap on the wave, where the drawing says.
export type WaveTap = {
  readonly x: number;
  readonly y: number;
  // The seconds since it came.
  readonly age: number;
  // 1, or less once a newer tap takes its place.
  readonly strength: number;
};

export type WaveMotion = Going & {
  // How much of the speed that a tap gives is left, from 1 to 0.
  readonly rush: number;
  // The taps that still show, the oldest first.
  readonly taps: readonly WaveTap[];
};

// How much of a distance is left after some seconds, for a move that slows down as it arrives: it
// never goes past its end, so nothing bounces.
export function left(seconds: number, quickness: number): number {
  'worklet';
  return Math.exp(-seconds / quickness);
}

export function goOn(going: Going, seconds: number): Going {
  'worklet';
  const awake = Math.max(0, going.awake - seconds);
  const target = awake > 0 ? 1 : 0;
  const pace = target + (going.pace - target) * left(seconds, GAINS_SPEED);
  return { moved: going.moved + pace * seconds, pace, awake };
}

export function isStill({ pace, awake }: Going): boolean {
  'worklet';
  return awake === 0 && pace < LEAST_PACE;
}

// What a tap does comes in a moment and fades in about a second and a half.
const OPENS_SECONDS = 0.07;
const FADES_SECONDS = 0.95;

// How much a tap shows, from 0 to less than 1.
export function tapDepth({ age, strength }: WaveTap): number {
  'worklet';
  return strength * (1 - left(age, OPENS_SECONDS)) * left(age, FADES_SECONDS);
}

// After this long, a tap shows no more.
export const TAP_SECONDS = 3;

// A tap makes the whole wave go up to about twice as fast for a moment.
const RUSHES = 1.1;
const RUSH_SECONDS = 0.8;

// Taps add up to this many. One more makes the oldest go, quickly but without a jump.
const MOST_TAPS = 4;
const GIVES_WAY = 0.06;
const LEAST_STRENGTH = 0.01;

export function tapWave(motion: WaveMotion, { x, y }: Pick<WaveTap, 'x' | 'y'>): WaveMotion {
  'worklet';
  const tap = { x, y, age: 0, strength: 1 };
  return { ...motion, awake: WAVE_AWAKE_SECONDS, rush: 1, taps: [...motion.taps, tap] };
}

export function nextWave(motion: WaveMotion, seconds: number): WaveMotion {
  'worklet';
  const going = goOn(motion, seconds);
  const tooMany = motion.taps.length - MOST_TAPS;
  return {
    ...going,
    moved: going.moved + going.pace * RUSHES * motion.rush * seconds,
    rush: motion.rush * left(seconds, RUSH_SECONDS),
    taps: motion.taps
      .map((tap, index) => ({
        ...tap,
        age: tap.age + seconds,
        strength: index < tooMany ? tap.strength * left(seconds, GIVES_WAY) : tap.strength,
      }))
      .filter(({ age, strength }) => age < TAP_SECONDS && strength > LEAST_STRENGTH),
  };
}

export function isAtRest(motion: WaveMotion): boolean {
  'worklet';
  return isStill(motion) && motion.taps.length === 0;
}

// For this long after a tap, what a tap moves goes by too far between two of the slower drawings.
const RUNS_FAST_SECONDS = 1.5;

export function runsFast({ taps }: WaveMotion): boolean {
  'worklet';
  return taps.some(({ age }) => age < RUNS_FAST_SECONDS);
}
