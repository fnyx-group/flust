import { flowerSize, heartSize, leastFlower } from '@/features/emergency/breathing-drawing';
import { RHYTHM_IDS, RHYTHMS } from '@/domain/breathing';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { maxFontScale, sizes, spacing, typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const { breathingPhase, breathingCount, quote } = typography;

const LOW = 300;

// Between a word and the petals, at the least.
const CLEAR = 12;

type Line = typeof breathingPhase | typeof breathingCount | typeof quote;

// Where the ink of a line is, from its top. Its glyphs are in the middle of its height.
function inkOf(text: string, { fontFamily, fontSize, lineHeight }: Line, scale: number) {
  const font = fontOf(fontFamily);
  const size = fontSize * scale;
  const baseline = (lineHeight * scale + (font.ascent - font.descent) * size) / 2;
  const inks = [...text].flatMap((character) => font.ink(character) ?? []);
  return {
    top: baseline - Math.max(...inks.map(({ top }) => top)) * size,
    bottom: baseline + Math.max(...inks.map(({ bottom }) => bottom)) * size,
    width: font.width(text) * size,
  };
}

// The petals go under the heart and never over it, so the edge of the heart is the nearest they come,
// at every moment of the breath. The heart keeps its size.
describe.each(supportedLanguages)('the words of the breathing in %s', (language) => {
  const { t } = createI18n(language);
  it.each([1, 1.15, 1.3, maxFontScale.breathingPhase])(
    'stay away from the petals at %s',
    (scale) => {
      // The lowest and the narrowest screens have the smallest flower.
      const radius = heartSize(flowerSize(320, LOW, scale), scale) / 2;
      const middle = (breathingPhase.lineHeight * scale + breathingCount.lineHeight) / 2;
      for (const { phase, seconds } of RHYTHM_IDS.flatMap((id) => RHYTHMS[id])) {
        const word = inkOf(t(`emergency.breathing.${phase}`), breathingPhase, scale);
        const count = inkOf(String(seconds), breathingCount, 1);
        const corners = [
          [word.width / 2, middle - word.top],
          [count.width / 2, breathingPhase.lineHeight * scale + count.bottom - middle],
        ] as const;
        for (const [x, y] of corners) expect(radius - Math.hypot(x, y)).toBeGreaterThan(CLEAR);
        // The seconds stay apart from the word over them.
        expect(breathingPhase.lineHeight * scale + count.top - word.bottom).toBeGreaterThan(6);
      }
    },
  );

  // On the flower that opens the breathing from the journey tab.
  it.each([1, maxFontScale.breathingPhase])(
    'leave room for the name of the button at %s',
    (scale) => {
      const word = inkOf(t('moment.breathe'), quote, scale);
      const middle = (quote.lineHeight * scale) / 2;
      const corner = Math.hypot(word.width / 2, Math.max(middle - word.top, word.bottom - middle));
      expect(heartSize(leastFlower(scale), scale) / 2 - corner).toBeGreaterThan(CLEAR);
    },
  );
});

const TALL = 900;

it('fits the narrowest screen, and stops growing on a wide one', () => {
  expect(flowerSize(320, TALL, 1)).toBeLessThan(320);
  expect(flowerSize(800, TALL, 1)).toBe(flowerSize(430, TALL, 1));
});

// The default line of a text without a line height, in shares of its size.
const LINE = 1.21;

// Someone opens the urge screen in a hard moment: breathing, a plan of three lines, the help and the
// exits show without scrolling. The heights are those of an iPhone 14, then of an Android phone of
// 360 by 780 with gestures, then with the three buttons of the system.
it.each([
  [390, 844 - spacing.screenTop - 34 - spacing.screen],
  [360, 780 - spacing.screenTop - 24 - spacing.screen],
  [360, 780 - spacing.screenTop - 48 - spacing.screen],
])('leaves room for the rest of the urge screen, %s points wide', (width, height) => {
  const { sectionLabel, quote, heading } = typography;
  const plan = spacing.s + sectionLabel.lineHeight + spacing.s + 3 * quote.lineHeight;
  const above = sizes.iconButton + spacing.xs + heading.lineHeight + sizes.touchTarget;
  const pinned =
    spacing.m + sizes.quickAction + spacing.m + sizes.button + spacing.xs + sizes.textButton;
  const flower = flowerSize(width, height, 1);
  expect(above + flower + spacing.m + plan + pinned).toBeLessThanOrEqual(height);
});

// So that hiding the plans, the trusted person and the reasons adds no height to the screen.
it.each(supportedLanguages)(
  'puts the button that hides the plans on the line of its label in %s',
  (language) => {
    const { t } = createI18n(language);
    const { sectionLabel, textButton } = typography;
    const width = (
      text: string,
      { fontFamily, fontSize }: typeof sectionLabel | typeof textButton,
    ) => fontOf(fontFamily).width(text) * fontSize;
    const room = 320 - 2 * spacing.screen - spacing.m;
    const line = (label: string, action: string) =>
      width(label, sectionLabel) + Math.max(sizes.touchTarget, width(action, textButton));
    for (const label of [
      'emergency.plan',
      'emergency.plans',
      'emergency.reasons',
      'trustedPerson.title',
    ] as const)
      expect(line(t(label), t('emergency.plansAndReasons.hide'))).toBeLessThan(room);
    for (const label of ['emergency.plansAndReasons.title', 'trustedPerson.title'] as const)
      expect(line(t(label), t('emergency.plansAndReasons.show'))).toBeLessThan(room);
  },
);

// "Keep busy" and "Write" stay on one line, and the help has the rest: one line from 360 points, two on
// a narrower screen.
it.each(supportedLanguages)('puts the three buttons side by side in %s', (language) => {
  const { t } = createI18n(language);
  const { segment, caption } = typography;
  const width = (text: string, { fontFamily, fontSize }: typeof segment | typeof caption) =>
    fontOf(fontFamily).width(text) * fontSize;
  const label = (key: 'emergency.exercises.open' | 'emergency.writeNote') =>
    width(t(key), segment) + 2 * 12;
  const left = (screen: number) =>
    screen -
    2 * spacing.screen -
    2 * spacing.s -
    label('emergency.exercises.open') -
    label('emergency.writeNote') -
    2 * 12;
  expect(left(360)).toBeGreaterThan(width(t('emergency.talk'), segment));
  const words = [...t('emergency.talk').split(' '), t('emergency.talkFor')];
  const widest = Math.max(...words.map((word) => width(word, caption)));
  expect(left(320)).toBeGreaterThan(widest);
});

const LARGEST_TEXT = 2;

type Type = { fontFamily: Parameters<typeof fontOf>[0]; fontSize: number; letterSpacing?: number };

function linesOf(text: string, { fontFamily, fontSize, letterSpacing = 0 }: Type, room: number) {
  const width = (part: string) =>
    (fontOf(fontFamily).width(part) * fontSize + part.length * letterSpacing) * LARGEST_TEXT;
  let lines = 1;
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line === '' ? word : `${line} ${word}`;
    if (line !== '' && width(longer) > room) lines += 1;
    line = line !== '' && width(longer) > room ? word : longer;
  }
  return lines;
}

// With large text, "Dark thoughts?" is over the flower: it shows whole under the header, above the
// pinned exits, on a small screen with the three buttons of the system.
describe.each(supportedLanguages)('the help of the urge screen at 2.0 in %s', (language) => {
  it.each([
    [320, 711],
    [360, 780],
  ])('is whole without scrolling on %s by %s', (width, height) => {
    const { t } = createI18n(language);
    const { tag, heading, button, textButton, caption, segment } = typography;
    const line = width - 2 * spacing.screen;
    const inside = height - spacing.screenTop - 48 - spacing.screen;
    const block = (text: string, type: Type, room: number, lineHeight = type.fontSize * LINE) =>
      linesOf(text, type, room) * lineHeight * LARGEST_TEXT;

    const tagRoom = line - sizes.iconButton - spacing.l - 2 * 14 - sizes.iconSmall - 6;
    const header = Math.max(
      sizes.iconButton,
      block(t('emergency.countdown', { count: 20 }), tag, tagRoom) + 2 * 5,
    );
    const title = block(t('emergency.title'), heading, line, heading.lineHeight);
    const helpRoom = line - 2 * 12;
    const help =
      2 * spacing.s +
      block(t('emergency.talkFor'), caption, helpRoom, 16) +
      block(t('emergency.talk'), segment, helpRoom, 18);
    const pinned =
      spacing.m +
      Math.max(sizes.button, block(t('emergency.held'), button, line - 32) + 2 * spacing.m) +
      spacing.xs +
      Math.max(sizes.textButton, block(t('emergency.lapse'), textButton, line - 32) + 2 * 10);
    expect(header + spacing.xs + title + spacing.m + help).toBeLessThanOrEqual(inside - pinned);
  });
});
