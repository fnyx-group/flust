import { createI18n } from '@/lib/i18n';
import { plainText } from '@/ui/accent';
import { maxFontScale, sizes, spacing, typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

type Type = {
  fontFamily: Parameters<typeof fontOf>[0];
  fontSize: number;
  letterSpacing?: number;
  lineHeight?: number;
};

// The lines a text takes at this scale, its words put one after the other as both platforms do.
function linesOf(text: string, type: Type, scale: number, room: number): number {
  const widthOf = (part: string) =>
    (fontOf(type.fontFamily).width(part) * type.fontSize +
      part.length * (type.letterSpacing ?? 0)) *
    scale;
  let lines = 1;
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line === '' ? word : `${line} ${word}`;
    if (widthOf(longer) > room && line !== '') {
      lines += 1;
      line = word;
    } else line = longer;
  }
  return lines;
}

// "Apply" comes right under the warning that flust closes, in the same scroll. Together they are
// lower than what shows under the title, so whoever sees the whole button has the warning over it.
describe.each(['fr', 'en'] as const)('the warning of the discreet mode in %s', (language) => {
  const { t } = createI18n(language);
  it.each([
    [320, 711, 1],
    [320, 711, 1.3],
    [320, 711, 2],
    [360, 800, 2],
  ])('shows whole with the button at %d by %d points, at a scale of %d', (width, height, scale) => {
    const room = width - 2 * spacing.screen;
    const { screenTitle, hint, button } = typography;
    const titleScale = Math.min(scale, maxFontScale.title);
    const title = linesOf(plainText(t('discreet.title')), screenTitle, titleScale, room);
    const header =
      spacing.screenTop +
      sizes.iconButton +
      spacing.l +
      title * screenTitle.lineHeight * titleScale +
      spacing.xl;
    const hintRoom = room - 2 * spacing.hint - sizes.hintIcon - spacing.hintGap;
    const warning =
      linesOf(t('discreet.closes'), hint, scale, hintRoom) * hint.lineHeight * scale +
      2 * spacing.hint;
    // A line of a button is at most 1.3 times its text.
    const label = linesOf(t('discreet.apply'), button, scale, room - 2 * spacing.l);
    const action = Math.max(sizes.button, label * button.fontSize * scale * 1.3 + 2 * spacing.l);
    expect(warning + spacing.m + action).toBeLessThanOrEqual(height - header);
  });
});
