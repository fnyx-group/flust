import { act, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';

import { SUPPORT_WINDOW_MS, type LapseRecord } from '@/domain/lapse';
import { MS_PER_DAY, MS_PER_MINUTE } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { QuotePlace } from '@/features/home/quote-place';
import { createI18n } from '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const i18n = createI18n('en');
const NOW = Date.UTC(2026, 11, 18, 12);
const SUPPORT = 'You did the hardest part by noting it.';
const lapse = { id: 1, at: NOW, recordedAt: NOW } as unknown as LapseRecord;

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => jest.useRealTimers());

function place(latestLapse: LapseRecord | null, shown = true) {
  return (
    <QuotePlace
      shown={shown}
      start={NOW - 9 * MS_PER_DAY}
      latestLapse={latestLapse}
      onQuoteLayout={() => undefined}
    />
  );
}

async function show(latestLapse: LapseRecord | null, shown = true) {
  const clock = createMinuteClock(NOW, nativeClockDeps);
  return render(place(latestLapse, shown), {
    wrapper: ({ children }) => (
      <I18nextProvider i18n={i18n}>
        <ClockContext value={clock}>{children}</ClockContext>
      </I18nextProvider>
    ),
  });
}

// Hidden from the eyes and from screen readers, the quote keeps being measured.
const quoteIsShown = () => screen.queryByLabelText(/^Quote of the day/) !== null;

it('shows the quote when no lapse was just logged', async () => {
  await show(null);
  expect(quoteIsShown()).toBe(true);
  expect(screen.queryByText(SUPPORT)).toBeNull();
});

it('shows the support line instead for six hours, then the quote again', async () => {
  await show(lapse);
  expect(screen.getByText(SUPPORT)).toBeOnTheScreen();
  expect(quoteIsShown()).toBe(false);

  await act(async () => jest.advanceTimersByTimeAsync(SUPPORT_WINDOW_MS - MS_PER_MINUTE));
  expect(screen.getByText(SUPPORT)).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(MS_PER_MINUTE));
  expect(screen.queryByText(SUPPORT)).toBeNull();
  expect(quoteIsShown()).toBe(true);
});

it('shows the quote again once the lapse is undone', async () => {
  const { rerender } = await show(lapse);
  await rerender(place(null));
  expect(screen.queryByText(SUPPORT)).toBeNull();
  expect(quoteIsShown()).toBe(true);
});

it('shows the support line even where the quote does not fit', async () => {
  await show(lapse, false);
  expect(screen.getByText(SUPPORT)).toBeOnTheScreen();
  expect(quoteIsShown()).toBe(false);
});
