import type { TFunction } from 'i18next';

import type { StreakDisplay } from '@/domain/streak';
import { COUNTER_GAP, counterHeight, counterType, phraseType } from '@/features/home/counter-type';
import { counterParts, currentParts } from '@/features/home/labels';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { spacing } from '@/ui/theme';
import { fontOf } from '@test/font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

type PhraseText = ReturnType<typeof phraseType>['text'];

const COUNTERS: StreakDisplay[] = [
  { unit: 'hours', hours: 0, minutes: 59 },
  { unit: 'hours', hours: 7, minutes: 40 },
  { unit: 'hours', hours: 23, minutes: 59 },
  ...[1, 9, 24, 99, 100, 999, 1000, 9999].map((days) => ({ unit: 'days' as const, days })),
];

// The window of the boards, and the narrowest ones of the layout matrix.
const WINDOWS = [
  [390, 844],
  [360, 780],
  [320, 711],
  [320, 568],
] as const;

function counted(t: TFunction, display: StreakDisplay) {
  const parts = counterParts(t, display);
  if ('phrase' in parts) throw new Error('No number');
  return parts;
}

const roomOf = (windowWidth: number) => windowWidth - 2 * spacing.screen - 2 * spacing.s;

// The width of the line as it is drawn: tabular figures, and the letter spacing after each letter.
function lineWidth(number: string, unit: string, [width, height]: readonly [number, number]) {
  const type = counterType({ number, unit, room: roomOf(width), windowHeight: height });
  const text = COUNTER_GAP + unit;
  return (
    fontOf(type.number.fontFamily).width(number, { tabular: true }) * type.number.fontSize +
    number.length * type.number.letterSpacing +
    fontOf(type.unit.fontFamily).width(text) * type.unit.fontSize +
    text.length * type.unit.letterSpacing
  );
}

describe.each(supportedLanguages)('the counter in %s', (language) => {
  const { t } = createI18n(language);

  it.each(WINDOWS)('stays on one line in a window of %d by %d points', (...window) => {
    for (const display of COUNTERS) {
      const { number, unit } = counted(t, display);
      expect(lineWidth(number, unit, window)).toBeLessThanOrEqual(roomOf(window[0]));
    }
  });

  it('has the size of the boards up to 99 days, and stays large with four figures', () => {
    const sizeOf = (days: number, [width, windowHeight]: readonly [number, number]) => {
      const { number, unit } = counted(t, { unit: 'days', days });
      return counterType({ number, unit, room: roomOf(width), windowHeight }).number.fontSize;
    };
    expect(sizeOf(24, WINDOWS[0])).toBe(121);
    expect(sizeOf(99, WINDOWS[0])).toBe(121);
    expect(sizeOf(9999, WINDOWS[2])).toBeGreaterThan(70);
  });
});

it('is smaller on a low screen, which keeps its height for the rest', () => {
  const sizeAt = (windowHeight: number) =>
    counterType({ number: '24', unit: 'jours', room: 400, windowHeight }).number.fontSize;
  expect(sizeAt(667)).toBe(96);
  expect(sizeAt(1000)).toBe(121);
});

it('is never higher than the place kept for it', () => {
  for (const [width, windowHeight] of WINDOWS) {
    for (const number of ['0', '24', '9999']) {
      const type = counterType({ number, unit: 'jours', room: roomOf(width), windowHeight });
      expect(type.number.lineHeight).toBeLessThanOrEqual(counterHeight(windowHeight));
    }
  }
});

it('stops at the size asked for', () => {
  const type = counterType({
    number: '54',
    unit: 'jours',
    room: 160,
    windowHeight: 844,
    largest: 44,
  });
  expect(type.number.fontSize).toBe(44);
});

describe.each(supportedLanguages)('the first minute in %s', (language) => {
  const { t } = createI18n(language);
  const phrases = [
    currentParts(t, { unit: 'starting' }),
    currentParts(t, { unit: 'hours', hours: 0, minutes: 0 }),
  ].map((parts) => {
    if (parts === null || !('phrase' in parts)) throw new Error('Not a phrase');
    return parts.phrase;
  });

  // The lines that both platforms make of a text: as many words as fit on each.
  function linesOf(
    phrase: string,
    { fontFamily, fontSize, letterSpacing }: PhraseText,
    room: number,
  ) {
    const widthOf = (text: string) =>
      fontOf(fontFamily).width(text) * fontSize + text.length * letterSpacing;
    const lines: string[] = [];
    for (const word of phrase.split(' ')) {
      const longer = [lines.at(-1), word].filter(Boolean).join(' ');
      if (lines.length > 0 && widthOf(longer) <= room) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return { count: lines.length, widest: Math.max(...lines.map(widthOf)) };
  }

  it.each(WINDOWS)('is on one line in a window of %d by %d points', (width, windowHeight) => {
    for (const phrase of phrases) {
      const room = roomOf(width);
      const { lines, text } = phraseType({ phrase, room, windowHeight, large: false });
      expect(lines).toBe(1);
      expect(linesOf(phrase, text, room).count).toBe(1);
      expect(text.fontSize).toBeGreaterThanOrEqual(width < 360 ? 26 : 30);
    }
  });

  it.each(WINDOWS)(
    'breaks between words only with large text, at %d by %d points, and keeps its place',
    (width, windowHeight) => {
      for (const phrase of phrases) {
        const room = roomOf(width);
        const { lines, text } = phraseType({ phrase, room, windowHeight, large: true });
        const drawn = linesOf(phrase, text, room);
        expect(drawn.count).toBeLessThanOrEqual(lines);
        expect(drawn.widest).toBeLessThanOrEqual(room);
        expect(lines * text.lineHeight).toBeLessThanOrEqual(counterHeight(windowHeight) + 0.1);
      }
    },
  );
});
