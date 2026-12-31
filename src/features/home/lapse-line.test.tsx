import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useMemo, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { openStorage, type Storage } from '@/data/open-storage';
import type { Journey } from '@/domain/journey';
import { undoDeadline, type LapseRecord } from '@/domain/lapse';
import { utcToLocal } from '@/domain/local-time';
import { MS_PER_DAY, MS_PER_MINUTE } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { LapseLine } from '@/features/home/lapse-line';
import { SessionContext, type Session } from '@/features/session/session-context';
import { deviceCalendar, deviceOffsetAt } from '@/features/shared/device-time';
import { formatDateTime } from '@/features/shared/time-picker/format';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { spacing, typography } from '@/ui/theme';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { fontOf } from '@test/font-file';
import { seedJourney } from '@test/seed';
import { touch } from '@test/touch';

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));

type LineStyle = (typeof typography)['body' | 'textButton'];

const i18n = createI18n('en');
const NOW = Date.UTC(2026, 11, 28, 12);
const START = NOW - 50 * MS_PER_DAY;
const UNDO = 'Undo the lapse you logged';
const SUPPORT = "It's good that you logged it.";
const setLapses = jest.fn();
const onHeight = jest.fn();
const DATED = formatDateTime(
  'en',
  utcToLocal(NOW + 30 * MS_PER_DAY, deviceOffsetAt),
  deviceCalendar().hour12,
);
let storage: Storage;

const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(10);
  });

// Home, reduced to what holds the lapse: the session follows what the line gives it.
function Home({ initial }: { initial: { journey: Journey; latestLapse: LapseRecord | null } }) {
  const [state, setState] = useState(initial);
  const clock = useMemo(() => createMinuteClock(START, nativeClockDeps), []);
  const session = {
    ...state,
    setLapses: (journey: Journey, latestLapse: LapseRecord | null) => {
      setLapses(journey, latestLapse);
      setState({ journey, latestLapse });
    },
  } as Partial<Session> as Session;
  return (
    <I18nextProvider i18n={i18n}>
      <StorageContext value={storage}>
        <SessionContext value={session}>
          <ClockContext value={clock}>
            <LapseLine {...state} onHeight={onHeight} />
          </ClockContext>
        </SessionContext>
      </StorageContext>
    </I18nextProvider>
  );
}

// Logs a lapse at each time, by the phone's clock then, and shows home now.
async function showAfterLapseAt(...times: number[]) {
  const phone = createFakeStorage();
  storage = unwrap(await openStorage(phone.deps));
  await seedJourney(phone, journeyOf(START));
  for (const at of times) {
    unwrap(await storage.lapses.record({ at, recordedAt: at, details: null, plan: null }));
  }
  const latestLapse = unwrap(await storage.lapses.latest());
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 375, height: 667 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <Home initial={{ journey: journeyOf(START, times), latestLapse }} />
    </SafeAreaProvider>,
  );
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  setLapses.mockClear();
  onHeight.mockClear();
});
afterEach(() => jest.useRealTimers());

// The clock was a month ahead: the streak counts nothing and no other lapse can be logged until
// then, and the undo used to be gone. It could also be a true lapse seen with the clock behind.
it('undoes a lapse still to come, once the person has seen its date and confirmed', async () => {
  await showAfterLapseAt(NOW + 30 * MS_PER_DAY);
  expect(screen.getByText(`Lapse of ${DATED}.`)).toBeOnTheScreen();
  expect(screen.queryByText(SUPPORT)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: UNDO }));
  await settle();
  expect(screen.getByText(`It is the one of ${DATED}.`, { exact: false })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep the lapse' }));
  await settle();
  expect(setLapses).not.toHaveBeenCalled();
  expect(unwrap(await storage.lapses.latest())).not.toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: UNDO }));
  await settle();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await settle();

  expect(setLapses.mock.calls).toEqual([[journeyOf(START), null]]);
  expect(unwrap(await storage.journey.load())).toEqual(journeyOf(START));
  expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
});

it('undoes a lapse just logged at once, without a date', async () => {
  await showAfterLapseAt(NOW);
  expect(screen.getByText(SUPPORT)).toBeOnTheScreen();
  const undo = screen.getByRole('button', { name: UNDO });
  expect(undo).toHaveStyle({ minHeight: 48 });
  await fireEvent.press(undo);
  await settle();
  expect(setLapses).toHaveBeenCalledTimes(1);
});

// The undo of the lapse before comes where the one just tapped was.
it('undoes one lapse only for a double tap', async () => {
  const before = NOW - MS_PER_MINUTE;
  await showAfterLapseAt(before, NOW);
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  await touch(screen.getByRole('button', { name: UNDO }));
  await touch(screen.getByRole('button', { name: UNDO }));
  await settle();
  expect(unwrap(await storage.journey.load())).toEqual(journeyOf(START, [before]));

  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  await touch(screen.getByRole('button', { name: UNDO }));
  await settle();
  expect(unwrap(await storage.journey.load())).toEqual(journeyOf(START));
});

it('says that it did not work, and lets the person try again', async () => {
  await showAfterLapseAt(NOW);
  jest.spyOn(storage.lapses, 'undo').mockResolvedValueOnce({ ok: false, error: 'storage-failed' });
  await fireEvent.press(screen.getByRole('button', { name: UNDO }));
  await settle();
  expect(screen.getByRole('alert')).toHaveTextContent("Couldn't undo it. Try again.");
  // What gives its height holds this text too.
  const [measured] = screen.container.queryAll((node) => 'onLayout' in node.props);
  expect(measured).toHaveTextContent(SUPPORT, { exact: false });
  expect(measured).toHaveTextContent("Couldn't undo it. Try again.", { exact: false });
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  await fireEvent.press(screen.getByRole('button', { name: UNDO }));
  await settle();
  expect(setLapses).toHaveBeenCalledTimes(1);
});

it('says nothing the day after a lapse', async () => {
  await showAfterLapseAt(NOW - MS_PER_DAY);
  expect(screen.queryByText(SUPPORT)).toBeNull();
  expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
  expect(onHeight.mock.calls).toEqual([[0]]);
});

it('shows its two parts until midnight, then says at once that it takes no height', async () => {
  const midnight = undoDeadline(NOW, deviceOffsetAt);
  await showAfterLapseAt(NOW);
  await act(async () => jest.advanceTimersByTimeAsync(midnight - NOW - MS_PER_MINUTE));
  expect(screen.getByText(SUPPORT)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: UNDO })).toBeOnTheScreen();
  expect(onHeight).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTimeAsync(MS_PER_MINUTE));
  expect(screen.queryByText(SUPPORT)).toBeNull();
  expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
  expect(onHeight.mock.calls).toEqual([[0]]);
});

// home-fit.test.ts counts on it.
it.each(supportedLanguages)('is on one row in %s at the default text size', (language) => {
  const { t } = createI18n(language);
  const width = (text: string, { fontFamily, fontSize, letterSpacing }: LineStyle) =>
    fontOf(fontFamily).width(text) * fontSize + text.length * letterSpacing;
  const line =
    width(t('home.lapse.support'), typography.body) +
    spacing.s +
    width(t('home.lapse.undo'), typography.textButton);
  expect(line).toBeLessThan(360 - 2 * spacing.screen);
});
