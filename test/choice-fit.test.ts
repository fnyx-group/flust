import { ACTION_IDS, REASON_IDS } from '@/domain/presets';
import { actionLabel, reasonLabel } from '@/features/shared/preset-labels';
import { createI18n } from '@/lib/i18n';
import { largeTextScale, sizes, spacing, typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

// The narrowest screen that flust is drawn for.
const CARD = 320 - 2 * spacing.screen - 2 * spacing.choiceHorizontal;
const MARK = sizes.radio + spacing.m;
const ICON = sizes.icon + spacing.m;

// Both platforms break a word that is wider than its line. The icon of a reason goes away above the
// large text scale (src/ui/check-list.tsx).
describe.each(['fr', 'en'] as const)('the words of the choices in %s', (language) => {
  const { t } = createI18n(language);
  const { fontFamily, fontSize, letterSpacing } = typography.row;
  const tooWide = (labels: readonly string[], scale: number, room: number) =>
    labels
      .flatMap((label) => label.split(' '))
      .filter(
        (word) =>
          (fontOf(fontFamily).width(word) * fontSize + word.length * letterSpacing) * scale > room,
      );
  const reasons = REASON_IDS.map((id) => reasonLabel(t, id));
  const actions = ACTION_IDS.map((id) => actionLabel(t, id));

  it('are whole beside an icon, up to where it goes away', () => {
    expect(tooWide(reasons, largeTextScale, CARD - MARK - ICON)).toEqual([]);
  });

  it('are whole without it at 2.0', () => {
    expect(tooWide([...reasons, ...actions], 2, CARD - MARK)).toEqual([]);
  });
});
