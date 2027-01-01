import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';

import { startBounds } from '@/domain/start-point';
import { MS_PER_DAY } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import { Calendar } from '@/features/shared/time-picker/calendar';
import { CleanDaysCalendar } from '@/features/statistics/clean-days-calendar';
import { createI18n } from '@/lib/i18n';

import { journeyOf } from './arbitraries';
import { roundViewsNotKept } from './round-views';

// On Android, a day that gets its background after the calendar is drawn stays round.

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2 }],
}));

const NOW = Date.UTC(2026, 11, 27, 12);
const english = createI18n('en');

it('keeps the round view of every day that can be chosen', async () => {
  function Picker() {
    const [at, setAt] = useState(NOW - MS_PER_DAY);
    return (
      <I18nextProvider i18n={english}>
        <Calendar
          selected={at}
          bounds={startBounds(NOW)}
          offsetAt={() => 0}
          firstWeekday={1}
          onSelect={(change) => setAt(change)}
        />
      </I18nextProvider>
    );
  }
  await render(<Picker />);
  expect(roundViewsNotKept()).toEqual([]);
  await fireEvent.press(screen.getByRole('button', { name: /December 15/ }));
  expect(screen.getByRole('button', { name: /December 15/ })).toBeSelected();
  expect(roundViewsNotKept()).toEqual([]);
});

it('keeps the round view of every day of the statistics, on another month too', async () => {
  const clock = { now: () => NOW, exactNow: () => NOW, subscribe: () => () => undefined };
  await render(
    <I18nextProvider i18n={english}>
      <ClockContext value={clock}>
        <CleanDaysCalendar journey={journeyOf(NOW - 40 * MS_PER_DAY)} />
      </ClockContext>
    </I18nextProvider>,
  );
  expect(roundViewsNotKept()).toEqual([]);
  await fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
  expect(screen.getByText('November 2026')).toBeOnTheScreen();
  expect(roundViewsNotKept()).toEqual([]);
});
