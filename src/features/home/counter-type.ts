import { fonts, typography } from '@/ui/theme';
import { wordWidth } from '@/ui/title-fit';

// The number of the boards, on a screen as tall as theirs.
const LARGEST = 121;
// A lower screen gets a smaller number, and keeps its height for the wave.
const HEIGHT_SHARE = 0.145;

const TRACKING = -0.04;

// A figure is this wide at most, in shares of the size, its letter spacing included. They all have
// the same width: counter-type.test.ts measures it.
const FIGURE_WIDTH = 0.6;

// The unit, 34 points beside the largest number.
const UNIT_SHARE = 34 / LARGEST;
const UNIT_TRACKING = -0.02;

// Between the number and the unit.
export const COUNTER_GAP = '\u00a0';

type Counter = {
  readonly number: string;
  readonly unit: string;
  // The width it has, in points.
  readonly room: number;
  readonly windowHeight: number;
  // The size it stops at, smaller where it is not the main thing on screen.
  readonly largest?: number;
  // The size of the unit, in shares of the number's: larger beside a small number, to stay readable.
  readonly unitShare?: number;
};

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// The size of a number that is not held back by the width, and the height kept for every number: the
// counter then takes the same height with four figures as with one, such as after a lapse.
export function counterHeight(windowHeight: number): number {
  return Math.floor(Math.min(LARGEST, windowHeight * HEIGHT_SHARE));
}

// The largest number that stays on one line with its unit, from "1 jour" to "1000 jours". It does
// not follow the system text size: it is already the largest text on screen.
export function counterType({
  number,
  unit,
  room,
  windowHeight,
  largest = LARGEST,
  unitShare = UNIT_SHARE,
}: Counter) {
  const width = number.length * FIGURE_WIDTH + wordWidth(`${COUNTER_GAP}${unit}`) * unitShare;
  const size = Math.floor(Math.min(largest, counterHeight(windowHeight), room / width));
  return {
    number: {
      ...typography.streakNumber,
      fontSize: size,
      lineHeight: size,
      letterSpacing: round(size * TRACKING),
    },
    unit: {
      fontFamily: fonts.medium,
      fontSize: round(size * unitShare),
      letterSpacing: round(size * unitShare * UNIT_TRACKING),
    },
  };
}

// What the counter says in the first minute, in place of a number: one text, in one style.
const LARGEST_PHRASE = 44;
const PHRASE_LINE = 1.15;
const PHRASE_TRACKING = -0.03;

// How much larger two lines must be to be worth it.
const WORTH_TWO_LINES = 1.2;

type Phrase = {
  readonly phrase: string;
  readonly room: number;
  readonly windowHeight: number;
  // Whether it may take two lines, cut between two words.
  readonly large: boolean;
};

// The width of a phrase on so many lines, one or two, in shares of its size: that of the longest one.
function phraseWidth(phrase: string, lines: 1 | 2): number {
  if (lines === 1) return wordWidth(phrase);
  const words = phrase.split(' ');
  const cuts = words.slice(1).map((_, index) => {
    const parts = [words.slice(0, index + 1), words.slice(index + 1)];
    return Math.max(...parts.map((part) => wordWidth(part.join(' '))));
  });
  return Math.min(...cuts);
}

// A phrase fills one line at most. With large text, it takes two where that makes it much larger. It
// keeps the height of the numbers, so that nothing under it moves a minute later.
export function phraseType({ phrase, room, windowHeight, large }: Phrase) {
  const sizeOn = (lines: 1 | 2) =>
    Math.floor(
      Math.min(
        LARGEST_PHRASE,
        room / phraseWidth(phrase, lines),
        counterHeight(windowHeight) / (lines * PHRASE_LINE),
      ),
    );
  const oneLine = sizeOn(1);
  const twoLines = large && phrase.includes(' ') ? sizeOn(2) : 0;
  const split = twoLines >= WORTH_TWO_LINES * oneLine;
  const size = split ? twoLines : oneLine;
  return {
    lines: split ? 2 : 1,
    text: {
      fontFamily: fonts.semiBold,
      fontSize: size,
      lineHeight: round(size * PHRASE_LINE),
      letterSpacing: round(size * PHRASE_TRACKING),
    },
  };
}
