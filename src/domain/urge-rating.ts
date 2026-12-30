// How strong an urge feels, as the person says it, before and after they watched it go by. These
// numbers are never stored: they last as long as the exercise is open
// (docs/decisions/0074-more-ways-through-an-urge.md).

export const HIGHEST_RATING = 10;

// Where the slider starts: high, since someone who opens the urge screen has one.
export const FIRST_RATING = 7;

export type RatingChange = 'lower' | 'same' | 'higher';

export function ratingChange(before: number, after: number): RatingChange {
  if (after === before) return 'same';
  return after < before ? 'lower' : 'higher';
}

// How high the wave of the exercise goes, 1 for the curve as it is drawn: nearly flat at 0. A worklet,
// for a number on its way from one rating to another.
export function waveRise(rating: number): number {
  'worklet';
  return 0.12 + 0.125 * rating;
}

// Each sentence of the ride stays this long, and they come back after the last one.
export const SENTENCE_SECONDS = 7;

// The wave and the sentences go by together for this long after the last touch, then stop together:
// someone who only watches has the time to, and a phone put down does not go on for good.
export const RIDE_MINUTES = 5;
