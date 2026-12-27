import { RANKS } from '@/domain/ranks';
import { collectionLayout } from '@/features/ranks/collection-layout';
import { createI18n } from '@/lib/i18n';
import { sizes, spacing, typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

type Type = { fontFamily: Parameters<typeof fontOf>[0]; fontSize: number; letterSpacing?: number };

// The widest word of a text, as the bundled fonts draw it on one line.
function widest(text: string, { fontFamily, fontSize, letterSpacing = 0 }: Type, scale: number) {
  const font = fontOf(fontFamily);
  const widths = text
    .split(/[ \u00a0]/)
    .map((word) => font.width(word) * fontSize + word.length * letterSpacing);
  return Math.max(...widths) * scale;
}

const CIRCLES = [...new Set(RANKS.map((rank) => rank.circle))];
const MOST_CELLS = Math.max(
  ...CIRCLES.map((circle) => RANKS.filter((rank) => rank.circle === circle).length),
);

// The layout matrix of the CI and the common phones: 485 and 673 points are a 1080 pixel screen at
// its smallest display sizes.
const WIDTHS = [320, 360, 375, 390, 411, 430, 485, 540, 600, 673, 800];
const SCALES = [0.85, 1, 1.15, 1.3, 1.31, 1.5, 1.8, 2];
const screens = WIDTHS.flatMap((width) => SCALES.map((fontScale) => ({ width, fontScale })));

// Both platforms break a word that is wider than its line.
describe.each(['fr', 'en'] as const)('the collection in %s', (language) => {
  const { t } = createI18n(language);

  it('breaks no name and no threshold in its cell', () => {
    const broken = screens.flatMap(({ width, fontScale }) => {
      const layout = collectionLayout(width, fontScale);
      const cell = layout.beside ? layout.cell : (width - 2 * spacing.screen) / layout.columns;
      const room = cell - 2 * sizes.currentRankOutline;
      return RANKS.filter(
        (rank) =>
          widest(t(`ranks.names.${rank.id}`), typography.label, fontScale) > room ||
          widest(t('units.day', { count: rank.threshold }), typography.caption, fontScale) > room,
      ).map((rank) => `${rank.id} ${width} ${fontScale}`);
    });
    expect(broken).toEqual([]);
  });

  it('breaks no name of a circle beside its ranks', () => {
    const broken = screens.flatMap(({ width, fontScale }) => {
      const layout = collectionLayout(width, fontScale);
      if (!layout.beside) return [];
      const room = width - 2 * spacing.screen - spacing.s - MOST_CELLS * layout.cell;
      return CIRCLES.filter(
        (circle) => widest(t(`ranks.circles.${circle}`), typography.cardTitle, fontScale) > room,
      ).map((circle) => `${circle} ${width} ${fontScale}`);
    });
    expect(broken).toEqual([]);
  });
});

it('puts the ranks beside their circle on a common phone, and under it with large text', () => {
  expect(collectionLayout(390, 1)).toEqual({ beside: true, cell: sizes.rankCell });
  expect(collectionLayout(320, 1)).toEqual({ beside: false, columns: 3 });
  expect(collectionLayout(390, 2)).toEqual({ beside: false, columns: 2 });
});
