import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { countdownUnit as unit, spacing, typography } from '@/ui/theme';

import { fontOf } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const { countdownNumber: number } = typography;

// The numbers do not follow the text size, and the narrowest screen of the layout matrix has 320
// points.
it.each(supportedLanguages)('the longest time left fits on one line in %s', (language) => {
  const { t } = createI18n(language);
  const figures = fontOf(number.fontFamily).width('2000', { tabular: true });
  const units = ` ${t('filter.request.unit.minutes')}   ${t('filter.request.unit.seconds')}`;
  const width =
    figures * number.fontSize +
    4 * number.letterSpacing +
    fontOf(unit.fontFamily).width(units) * unit.fontSize;
  expect(width).toBeLessThanOrEqual(320 - 2 * spacing.screen - 2 * spacing.s);
});
