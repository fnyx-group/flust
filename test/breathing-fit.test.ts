import { diskSize, FLOWER_CLOSED, flowerSize } from '@/features/emergency/breathing-drawing';
import { RHYTHM_IDS, RHYTHMS } from '@/domain/breathing';
import { createI18n } from '@/lib/i18n';
import { maxFontScale, sizes, spacing, typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const { breathingPhase, breathingCount } = typography;

// How wide a disk is at a distance above its center.
const chord = (disk: number, above: number) => 2 * Math.sqrt((disk / 2) ** 2 - above ** 2);

it.each(['fr', 'en'] as const)(
  'keeps the phase and the seconds inside the disk in %s',
  (language) => {
    const { t } = createI18n(language);
    for (const scale of [1, 1.3, maxFontScale.breathingPhase]) {
      const disk = diskSize(scale);
      const phaseHeight = breathingPhase.lineHeight * scale;
      const top = (phaseHeight + breathingCount.lineHeight) / 2;
      for (const { phase } of RHYTHM_IDS.flatMap((id) => RHYTHMS[id])) {
        const words = t(`emergency.breathing.${phase}`);
        const width =
          fontOf(breathingPhase.fontFamily).width(words) * breathingPhase.fontSize * scale;
        expect(width).toBeLessThan(chord(disk, top - 3 * scale));
      }
    }
  },
);

const TALL = 900;
const LOW = 300;

it('leaves petals to see around the disk, even closed on a small screen with large text', () => {
  for (const scale of [1, maxFontScale.breathingPhase]) {
    const disk = diskSize(scale);
    const closed = flowerSize(320, LOW, disk) * FLOWER_CLOSED;
    expect(closed - disk).toBeGreaterThan(40);
  }
});

it('fits the narrowest screen, and stops growing on a wide one', () => {
  const disk = diskSize(1);
  expect(flowerSize(320, TALL, disk)).toBeLessThan(320);
  expect(flowerSize(800, TALL, disk)).toBe(flowerSize(430, TALL, disk));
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
  const flower = flowerSize(width, height, diskSize(1));
  expect(above + flower + spacing.m + plan + pinned).toBeLessThanOrEqual(height);
});

// "Keep busy" and "Write" stay on one line, and the help has the rest: one line from 360 points, two on
// a narrower screen.
it.each(['fr', 'en'] as const)('puts the three buttons side by side in %s', (language) => {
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
describe.each(['fr', 'en'] as const)('the help of the urge screen at 2.0 in %s', (language) => {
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
