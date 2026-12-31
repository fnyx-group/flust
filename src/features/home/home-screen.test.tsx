import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { undoDeadline, type LapseRecord } from '@/domain/lapse';
import { EMPTY_DRAFT } from '@/domain/onboarding';
import { MS_PER_DAY, MS_PER_MINUTE } from '@/domain/time';
import { HomeScreen } from '@/features/home/home-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { SessionContext, type Session } from '@/features/session/session-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The height home gives the wave from the heights it measures, on the day of a lapse. home-fit.test.ts
// has the sizes.

const mockStatus = { available: false } as const;
const mockFilter = { status: () => mockStatus, check: () => undefined };
jest.mock('@/features/filter/use-app-filter', () => ({ useAppFilter: () => mockFilter }));
jest.mock('@/features/reminders/notifier', () => ({ notifier: {} }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));

const NOW = Date.UTC(2026, 11, 22, 12);
const SUPPORT = "It's good that you logged it.";
const LINE = 48;
const lock = { locked: false, security: { kind: 'none' } } as LockApi;
const lapse = { id: 1, at: NOW, recordedAt: NOW } as unknown as LapseRecord;
let storage: Storage;

const session = (latestLapse: LapseRecord | null): Session => ({
  journey: journeyOf(NOW - 5 * MS_PER_DAY, latestLapse === null ? [] : [NOW]),
  draft: EMPTY_DRAFT,
  unlockedRanks: [],
  announcedSeal: 0,
  latestLapse,
  checkIns: [],
  lowMoodDismissedDay: null,
  setJourney: () => undefined,
  setLapses: () => undefined,
  announceUnlock: () => false,
  announceSeal: () => false,
  setCheckIn: () => undefined,
  dismissLowMood: () => undefined,
});

async function openHome(latestLapse: LapseRecord | null) {
  await renderRouter(
    { index: HomeScreen },
    {
      wrapper: ({ children }) => (
        <I18nextProvider i18n={createI18n('en')}>
          <LockContext value={lock}>
            <StorageContext value={storage}>
              <SessionContext value={session(latestLapse)}>{children}</SessionContext>
            </StorageContext>
          </LockContext>
        </I18nextProvider>
      ),
    },
  );
  await act(async () => jest.advanceTimersByTimeAsync(0));
}

type Drawn = ReturnType<typeof screen.getByText>;
const styleOf = ({ props }: Drawn) => StyleSheet.flatten<ViewStyle>(props.style as ViewStyle) ?? {};

// The closest view around a text that home measures.
function measuredAround(text: string | RegExp): Drawn {
  let view: Drawn | null = screen.getByText(text, { includeHiddenElements: true });
  while (view !== null && typeof view.props.onLayout !== 'function') view = view.parent;
  if (view === null) throw new Error('Home does not measure it.');
  return view;
}

const layOut = (view: Drawn, height: number) =>
  fireEvent(view, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 335, height } } });

// The parts that home measures but the line, whose heights do not matter here.
async function layOutTheRest() {
  await layOut(measuredAround('How are you today?'), 130);
  await layOut(measuredAround('I have an urge'), 56);
  await layOut(measuredAround('I had a lapse'), 48);
  // What is left: the body, the place of the low mood card and the counter, by what they hold.
  const measured = screen.container.queryAll((node) => typeof node.props.onLayout === 'function');
  for (const view of measured) {
    const holds = (text: string | RegExp) =>
      within(view).queryAllByText(text, { includeHiddenElements: true }).length > 0;
    if (holds('I have an urge') && holds('How are you today?')) await layOut(view, 717);
    else if (holds(/December/) && !holds('How are you today?')) await layOut(view, 180);
    else if (view.children.length === 0) await layOut(view, 0);
  }
}

const sea = () => {
  const [view] = screen.container.queryAll((node) => 'onTouchCancel' in node.props);
  if (view === undefined) throw new Error('No wave.');
  return view;
};
const wave = () => Number(styleOf(sea()).height);
// Screen readers and taps do not reach what is still being measured.
const unseen = () => screen.queryByText('How are you today?') === null;

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  const window = { width: 411, height: 914, fontScale: 1, scale: 2.625 };
  Dimensions.set({ window, screen: window });
  storage = unwrap(await openStorage(createFakeStorage().deps));
});
afterEach(() => jest.useRealTimers());

it('stays unseen until the line of a lapse is measured, then has a lower wave until midnight', async () => {
  await openHome(null);
  await layOutTheRest();
  expect(unseen()).toBe(false);
  const usual = wave();
  await screen.unmount();

  await openHome(lapse);
  await layOutTheRest();
  expect(unseen()).toBe(true);
  await layOut(measuredAround(SUPPORT), LINE);
  expect(unseen()).toBe(false);
  expect(wave()).toBe(usual - LINE);

  const midnight = undoDeadline(NOW, deviceOffsetAt);
  await act(async () => jest.advanceTimersByTimeAsync(midnight - NOW - MS_PER_MINUTE));
  expect(wave()).toBe(usual - LINE);
  // Nothing is laid out again here: the line says by itself that it is gone.
  await act(async () => jest.advanceTimersByTimeAsync(MS_PER_MINUTE));
  expect(screen.queryByText(SUPPORT)).toBeNull();
  expect(wave()).toBe(usual);
});

// The rows move with the wave, and the rounding of their edges to pixels changes their height a little.
it('does not change the wave for a pixel, which would change the rows again, without end', async () => {
  await openHome(null);
  await layOutTheRest();
  const before = wave();
  await layOut(measuredAround('How are you today?'), 130 + 1 / 2.75);
  expect(wave()).toBe(before);
  await layOut(measuredAround('How are you today?'), 140);
  expect(wave()).toBe(before - 10);
});

it('keeps the date away from the number, and the wave from the counter and from what is under it', async () => {
  await openHome(null);
  expect(styleOf(measuredAround(/December/)).gap).toBe(18);
  const middle = sea().parent;
  expect(middle?.children).toEqual([measuredAround(/December/), sea()]);
  expect(middle).toHaveStyle({ gap: 12, paddingVertical: 12 });
});

it('puts the line of a lapse between the wave and the rows, and counts all of it', async () => {
  jest.spyOn(storage.lapses, 'undo').mockResolvedValueOnce({ ok: false, error: 'storage-failed' });
  await openHome(lapse);
  await layOutTheRest();
  const line = measuredAround(SUPPORT);
  await layOut(line, LINE);
  const around = line.parent?.children ?? [];
  const place = around.indexOf(line);
  expect(around[place - 1]).toBe(sea().parent);
  expect(around[place + 1]).toBe(measuredAround('How are you today?'));
  expect(within(line).queryByText('I had a lapse')).toBeNull();

  const before = wave();
  // Later than the taps that home ignores as it shows.
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  await fireEvent.press(screen.getByRole('button', { name: 'Undo the lapse you logged' }));
  await act(async () => jest.advanceTimersByTimeAsync(10));
  await layOut(measuredAround("Couldn't undo it. Try again."), LINE + 28);
  expect(wave()).toBe(before - 28);
});
