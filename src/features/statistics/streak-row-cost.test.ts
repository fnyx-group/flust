import { streakRowText } from '@/features/statistics/labels';
import { createI18n } from '@/lib/i18n';
import { fixedOffset } from '@test/zones';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'fr' }] }));

// A journey can list thousands of streaks, each with two dates, and making a formatter is slow.
it('makes one formatter for all the rows of a list', () => {
  const { t } = createI18n('fr');
  const make = jest.spyOn(Intl, 'DateTimeFormat');
  const now = Date.UTC(2026, 11, 28);
  const rows = Array.from({ length: 50 }, (_, index) => {
    const start = Date.UTC(2026, 0, 1 + 3 * index);
    const streak = { start, end: start + 2 * 86_400_000, ms: 2 * 86_400_000 };
    return streakRowText(t, 'fr', streak, fixedOffset(0), now).dates;
  });

  expect(rows[0]).toBe('Du 1er janvier au 3 janvier');
  expect(make).toHaveBeenCalledTimes(1);
  make.mockRestore();
});
