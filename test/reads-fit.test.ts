import { TEXT_ROOM } from '@/features/reads/reads-screen';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { sizes, spacing, typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

type Style = typeof typography.screenTitle | typeof typography.prose;

const IDS = ['habit', 'perfection', 'urge', 'therapy'] as const;

const widthOf = (text: string, { fontFamily, fontSize, letterSpacing }: Style) =>
  fontOf(fontFamily).width(text) * fontSize + text.length * letterSpacing;

function heightOf(text: string, style: Style, room: number): number {
  let lines = 1;
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line === '' ? word : `${line} ${word}`;
    const wraps = line !== '' && widthOf(longer, style) > room;
    if (wraps) lines += 1;
    line = wraps ? word : longer;
  }
  return lines * style.lineHeight;
}

describe.each(supportedLanguages)('the short texts in %s', (language) => {
  const { t } = createI18n(language);

  // The titles are then at the same height on every page.
  it.each(IDS)('leave the wave its room on a screen 390 points wide, %s', (id) => {
    const room = 390 - 2 * spacing.screen;
    const row = sizes.row + 2;
    const height =
      heightOf(t(`reads.texts.${id}.title`), typography.screenTitle, room) +
      spacing.m +
      heightOf(t(`reads.texts.${id}.body`), typography.prose, room) +
      spacing.l +
      row;
    expect(height).toBeLessThanOrEqual(TEXT_ROOM);
  });

  it('break no word at a text scale of 2.0 on a screen 320 points wide', () => {
    const room = 320 - 2 * spacing.screen;
    const words = IDS.flatMap((id) => t(`reads.texts.${id}.body`).split(' '));
    expect(words.filter((word) => 2 * widthOf(word, typography.prose) > room)).toEqual([]);
  });
});
