import { render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import type { RankId } from '@/domain/ranks';
import { MS_PER_DAY, MS_PER_HOUR } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import type { TickClock } from '@/features/clock/minute-clock';
import { LapseSummaryCards } from '@/features/lapse/summary-cards';
import { createI18n } from '@/lib/i18n';
import { journeyOf } from '@test/arbitraries';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'fr' }] }));

const french = createI18n('fr');
const NOW = Date.UTC(2026, 11, 18, 12);
const clock: TickClock = { now: () => NOW, exactNow: () => NOW, subscribe: () => () => undefined };
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };

type Shown = {
  fontScale?: number;
  at?: number;
  announcedSeal?: number;
  unlockedRanks?: readonly RankId[];
  // How long ago each one was.
  lapses?: readonly number[];
};

async function show(
  sinceMs: number,
  { fontScale = 1, at, announcedSeal = 0, unlockedRanks = [], lapses = [] }: Shown = {},
) {
  const window = { width: 320, height: 711, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
  await render(
    <I18nextProvider i18n={french}>
      <ClockContext value={clock}>
        <LapseSummaryCards
          journey={journeyOf(
            NOW - sinceMs,
            lapses.map((ago) => NOW - ago),
          )}
          at={at ?? null}
          unlockedRanks={unlockedRanks}
          announcedSeal={announcedSeal}
        />
      </ClockContext>
    </I18nextProvider>,
  );
}

// Whether the days and the emblem share a line.
function besideEmblem(days: string): boolean {
  const line = screen.getByLabelText(days).parent;
  return StyleSheet.flatten(line?.props.style as ViewStyle)?.flexDirection === 'row';
}

afterEach(() => Dimensions.set(initial));

it('says what is kept, and not the streak when it is the same number', async () => {
  await show(54 * MS_PER_DAY);
  expect(screen.getByLabelText('54 jours propres, conservés')).toBeOnTheScreen();
  expect(screen.getByText('Ton rang reste Rivage.')).toBeOnTheScreen();
  // The first streak is the total: said once.
  expect(screen.queryByText(/sur cette série/)).toBeNull();
});

it('says the streak that ended once it is shorter than the total', async () => {
  await show(54 * MS_PER_DAY, { lapses: [12 * MS_PER_DAY] });
  expect(screen.getByLabelText('54 jours propres, conservés')).toBeOnTheScreen();
  expect(screen.getByText('12 jours sur cette série')).toBeOnTheScreen();
});

it('says a streak shorter than a day in hours, without a rank before the first one', async () => {
  await show(3 * MS_PER_HOUR);
  expect(screen.getByText('3\u00a0h sur cette série')).toBeOnTheScreen();
  expect(screen.queryByText(/^Ton rang/)).toBeNull();
  // Nor a card for no day at all.
  expect(screen.queryByText(/propre/)).toBeNull();
});

it('shows nothing at the very start, where there is nothing to keep', async () => {
  await show(20_000);
  expect(screen.toJSON()).toBeNull();
});

it('shows the rank kept without a total of zero', async () => {
  await show(3 * MS_PER_HOUR, { unlockedRanks: ['novice'] });
  expect(screen.getByText('Ton rang reste Source.')).toBeOnTheScreen();
  expect(screen.queryByText(/propre/)).toBeNull();
});

it('puts the days over the emblem with large text or four digits', async () => {
  const days = '54 jours propres, conservés';
  await show(54 * MS_PER_DAY);
  expect(besideEmblem(days)).toBe(true);
  await show(54 * MS_PER_DAY, { fontScale: 2 });
  expect(besideEmblem(days)).toBe(false);
  await show(1_200 * MS_PER_DAY);
  expect(besideEmblem('1200 jours propres, conservés')).toBe(false);
});

it('keeps the yearly seal with its rank', async () => {
  await show(800 * MS_PER_DAY);
  expect(screen.getByText('Ton rang reste Océan, an II.')).toBeOnTheScreen();
  // One announced before a first lapse, that these days alone would not reach.
  await show(400 * MS_PER_DAY, { announcedSeal: 3 });
  expect(screen.getByText('Ton rang reste Océan, an III.')).toBeOnTheScreen();
});

it('counts up to the time chosen, not to now', async () => {
  await show(54 * MS_PER_DAY, { at: NOW - 2 * MS_PER_DAY });
  expect(screen.getByText('52 jours sur cette série')).toBeOnTheScreen();
  await show(5 * MS_PER_HOUR, { at: NOW - 3 * MS_PER_HOUR });
  expect(screen.getByText('2\u00a0h sur cette série')).toBeOnTheScreen();
});
