import { ALL_HELP_ENTRIES } from '@/domain/help-resources';
import { rowLayout, textRoom } from '@/features/help/row-layout';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

type Type = { fontFamily: Parameters<typeof fontOf>[0]; fontSize: number; letterSpacing?: number };

// On one line, as the bundled fonts draw it.
function widthOf(text: string, { fontFamily, fontSize, letterSpacing = 0 }: Type, scale: number) {
  const tabular = fontFamily === typography.helpNumber.fontFamily;
  return (
    (fontOf(fontFamily).width(text, { tabular }) * fontSize + text.length * letterSpacing) * scale
  );
}

const widest = (text: string, type: Type, scale: number) =>
  Math.max(...text.split(/[ \u00a0]/).map((word) => widthOf(word, type, scale)));

const WIDTHS = [320, 340, 360, 390, 430];
const SCALES = [1, 1.15, 1.3, 1.5, 2];

// Both platforms break a word, or a group of figures, that is wider than its line.
it.each(supportedLanguages)('breaks no word and no group of a number in %s', (language) => {
  const { t } = createI18n(language);
  const broken = ALL_HELP_ENTRIES.flatMap((entry) =>
    WIDTHS.flatMap((width) =>
      SCALES.filter((fontScale) => {
        const name = t(`help.entries.${entry.id}.name`);
        const row = { number: entry.display, name, width, fontScale };
        const layout = rowLayout(row);
        const room = textRoom(layout, row);
        // Stacked, the number shares its line with the button.
        const numberRoom = layout === 'inline' ? Infinity : textRoom('over', row);
        return (
          widest(name, typography.row, fontScale) > room ||
          widest(t(`help.entries.${entry.id}.detail`), typography.detail, fontScale) > room ||
          widest(entry.display, typography.helpNumber, fontScale) > numberRoom
        );
      }).map((fontScale) => `${entry.id} ${width} ${fontScale}`),
    ),
  );
  expect(broken).toEqual([]);
});

// These rows have no number, and keep their button beside them at any size.
it.each(supportedLanguages)('breaks no word of the trusted person in %s', (language) => {
  const { t } = createI18n(language);
  const room = textRoom('over', { number: '', name: '', width: 320, fontScale: 2 });
  const name = 'Maximilienne';
  expect(widest(t('trustedPerson.write', { name }), typography.row, 2)).toBeLessThan(room);
  expect(widest(t('trustedPerson.writeDetail'), typography.detail, 2)).toBeLessThan(room);
});

it('keeps a short number, its name and the button on one line on a common phone', () => {
  const { t } = createI18n('fr');
  const layouts = ALL_HELP_ENTRIES.filter(({ display }) => display.length <= 4).map((entry) =>
    rowLayout({
      number: entry.display,
      name: t(`help.entries.${entry.id}.name`),
      width: 360,
      fontScale: 1,
    }),
  );
  expect(new Set(layouts)).toEqual(new Set(['inline']));
});
