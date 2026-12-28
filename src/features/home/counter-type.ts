import { accentType, typography } from '@/ui/theme';
import { accentWidth } from '@/ui/title-fit';

// The number of the boards, on a screen as tall as theirs.
const LARGEST = 121;
// A lower screen gets a smaller number, and keeps its height for the wave.
const HEIGHT_SHARE = 0.145;

const TRACKING = -0.048;

// A figure is this wide at most, in shares of the size, its letter spacing included. They all have
// the same width: counter-type.test.ts measures it.
const FIGURE_WIDTH = 0.6;

// The italic of the unit, 56 points beside the largest number.
const UNIT_SHARE = 56 / LARGEST;

// Between the number and the unit: the spaces of the italic are thin.
export const COUNTER_GAP = '\u00a0\u00a0';

type Counter = {
  readonly number: string;
  readonly unit: string;
  // The width it has, in points.
  readonly room: number;
  readonly windowHeight: number;
  // The size it stops at, smaller where it is not the main thing on screen.
  readonly largest?: number;
};

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// The size of a number that is not held back by the width, and the height kept for every number: the
// counter then takes the same height with four figures as with one, such as after a lapse.
export function counterHeight(windowHeight: number): number {
  return Math.floor(Math.min(LARGEST, windowHeight * HEIGHT_SHARE));
}

// The largest number that stays on one line with its unit, from "Ça commence" to "1000 jours". It does
// not follow the system text size: it is already the largest text on screen.
export function counterType({ number, unit, room, windowHeight, largest = LARGEST }: Counter) {
  const width = number.length * FIGURE_WIDTH + accentWidth(`${COUNTER_GAP}${unit}`) * UNIT_SHARE;
  const size = Math.floor(Math.min(largest, counterHeight(windowHeight), room / width));
  return {
    number: {
      ...typography.streakNumber,
      fontSize: size,
      lineHeight: size,
      letterSpacing: round(size * TRACKING),
    },
    unit: {
      fontFamily: accentType.fontFamily,
      fontSize: round(size * UNIT_SHARE),
      letterSpacing: round(size * UNIT_SHARE * accentType.tracking),
    },
  };
}
