import { act, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';

import { SUPPORT_WINDOW_MS, type LapseRecord } from '@/domain/lapse';
import { MS_PER_MINUTE } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { SupportLine } from '@/features/home/lapse-lines';
import { createI18n } from '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const i18n = createI18n('en');
const NOW = Date.UTC(2026, 11, 18, 12);
const SUPPORT = 'Thank you for noting it. Take care of yourself.';
const lapse = { id: 1, at: NOW, recordedAt: NOW } as unknown as LapseRecord;

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => jest.useRealTimers());

async function show(latestLapse: LapseRecord | null) {
  const clock = createMinuteClock(NOW, nativeClockDeps);
  return render(<SupportLine latestLapse={latestLapse} />, {
    wrapper: ({ children }) => (
      <I18nextProvider i18n={i18n}>
        <ClockContext value={clock}>{children}</ClockContext>
      </I18nextProvider>
    ),
  });
}

it('says nothing when no lapse was just logged', async () => {
  await show(null);
  expect(screen.toJSON()).toBeNull();
});

it('shows the support line for six hours', async () => {
  await show(lapse);
  expect(screen.getByText(SUPPORT)).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(SUPPORT_WINDOW_MS - MS_PER_MINUTE));
  expect(screen.getByText(SUPPORT)).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTimeAsync(MS_PER_MINUTE));
  expect(screen.toJSON()).toBeNull();
});

it('goes away once the lapse is undone', async () => {
  const { rerender } = await show(lapse);
  await rerender(<SupportLine latestLapse={null} />);
  expect(screen.toJSON()).toBeNull();
});
