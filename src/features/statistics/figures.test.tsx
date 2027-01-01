import { render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';

import { MS_PER_DAY, MS_PER_HOUR } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import type { TickClock } from '@/features/clock/minute-clock';
import { Figures } from '@/features/statistics/figures';
import { createI18n } from '@/lib/i18n';
import { journeyOf } from '@test/arbitraries';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'fr' }] }));

const NOW = Date.UTC(2026, 11, 18, 12);
const clock: TickClock = { now: () => NOW, exactNow: () => NOW, subscribe: () => () => undefined };
const NOTE =
  'Le calendrier suit les dates. Pour ta série et ton cumul, un jour compte après 24 heures.';

async function show(sinceMs: number, lapses: readonly number[] = []) {
  await render(
    <I18nextProvider i18n={createI18n('fr')}>
      <ClockContext value={clock}>
        <Figures journey={journeyOf(NOW - sinceMs, lapses)} />
      </ClockContext>
    </I18nextProvider>,
  );
}

it('shows the streak and the total of clean days', async () => {
  await show(12 * MS_PER_DAY);
  expect(screen.getByLabelText('En cours, 12 jours')).toBeOnTheScreen();
  expect(screen.getByLabelText('Cumul, 12 jours')).toBeOnTheScreen();
  expect(screen.getByText(NOTE)).toBeOnTheScreen();
});

it('keeps the total for the first whole day, and says from the first one how days are counted', async () => {
  await show(5 * MS_PER_HOUR);
  expect(screen.getByLabelText('En cours, 5 heures')).toBeOnTheScreen();
  expect(screen.queryByLabelText(/^Cumul/)).toBeNull();
  expect(screen.getByText(NOTE)).toBeOnTheScreen();
});

it('counts a day once 24 hours have passed, as its line says', async () => {
  await show(MS_PER_DAY - 1);
  expect(screen.getByLabelText('En cours, 23 heures 59 minutes')).toBeOnTheScreen();
  expect(screen.queryByLabelText(/^Cumul/)).toBeNull();
  expect(screen.getByText(NOTE)).toBeOnTheScreen();
  await screen.unmount();
  await show(MS_PER_DAY);
  expect(screen.getByLabelText('En cours, 1 jour')).toBeOnTheScreen();
  expect(screen.getByLabelText('Cumul, 1 jour')).toBeOnTheScreen();
});

it('leaves the first minute to the list of streaks', async () => {
  await show(20_000);
  expect(screen.toJSON()).toBeNull();
  await show(12 * MS_PER_DAY, [NOW - 20_000]);
  expect(screen.queryByLabelText(/^En cours/)).toBeNull();
  expect(screen.getByLabelText('Cumul, 11 jours')).toBeOnTheScreen();
});

it('says that the time seems wrong rather than count from it', async () => {
  await show(-MS_PER_HOUR);
  expect(
    screen.getByText("L'heure du t\u00e9l\u00e9phone semble fausse. V\u00e9rifie-la."),
  ).toBeOnTheScreen();
  expect(screen.queryByLabelText(/^(En cours|Cumul)/)).toBeNull();
});
