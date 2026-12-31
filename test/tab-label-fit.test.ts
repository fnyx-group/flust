import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { TAB_PADDING, tabLabelScale } from '@/ui/tab-label-scale';
import { fonts, maxFontScale, typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const { fontSize } = typography.tabLabel;

describe.each(supportedLanguages)('the labels of the tabs in %s', (language) => {
  const { t } = createI18n(language);
  const labels = [t('tabs.home'), t('tabs.journal'), t('tabs.journey'), t('tabs.settings')];

  // The label of the active tab is the widest, in 600.
  it.each([320, 360, 375, 411])('are whole on one line on %d points', (width) => {
    for (const fontScale of [0.85, 1, 1.3, 2]) {
      const size = fontSize * tabLabelScale(labels, width, fontScale);
      const room = width / 4 - 2 * TAB_PADDING;
      for (const label of labels) {
        expect(fontOf(fonts.semiBold).width(label) * size).toBeLessThanOrEqual(room);
      }
    }
  });

  it('have their own size on 360 points, and hardly less on 320', () => {
    expect(tabLabelScale(labels, 360, 1)).toBe(1);
    expect(fontSize * tabLabelScale(labels, 320, 1)).toBeGreaterThan(10);
  });
});

it('lets the short labels grow up to their cap', () => {
  const { t } = createI18n('fr');
  const labels = [t('tabs.home'), t('tabs.journal'), t('tabs.journey'), t('tabs.settings')];
  expect(tabLabelScale(labels, 360, 2)).toBe(maxFontScale.tabLabel);
});
