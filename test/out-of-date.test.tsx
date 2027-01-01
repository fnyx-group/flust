import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { parseCustomText } from '@/domain/custom-text';
import { parseNoteContent } from '@/domain/journal';
import { EMPTY_DRAFT } from '@/domain/onboarding';
import { err } from '@/domain/result';
import { MS_PER_DAY } from '@/domain/time';
import { JournalScreen } from '@/features/journal/journal-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { ReasonScreen } from '@/features/profile/reason-screen';
import { ReasonsAndPlansScreen } from '@/features/profile/reasons-and-plans-screen';
import { SessionContext, type Session } from '@/features/session/session-context';
import { StatisticsScreen } from '@/features/statistics/statistics-screen';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';
import { touch } from './touch';

// The screens that read again on each return, when that read fails: what was there stays, and a
// notice says that it may be old.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/reminders/notifier', () => ({ notifier: {} }));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 1_000 } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const NOW = Date.UTC(2026, 11, 18, 12);
const english = createI18n('en');
const lock = { locked: false } as LockApi;
const session = {
  journey: journeyOf(NOW - 25 * MS_PER_DAY),
  draft: EMPTY_DRAFT,
  unlockedRanks: [],
  announcedSeal: 0,
  latestLapse: null,
  checkIns: [],
} as unknown as Session;
let storage: Storage;
let announced: string[];

const pass = (ms = 500) => act(async () => jest.advanceTimersByTimeAsync(ms));

function Root() {
  return (
    <I18nextProvider i18n={english}>
      <LockContext value={lock}>
        <StorageContext value={storage}>
          <SessionContext value={session}>
            <Stack screenOptions={{ headerShown: false }} />
          </SessionContext>
        </StorageContext>
      </LockContext>
    </I18nextProvider>
  );
}

async function open(initialUrl: string) {
  await renderRouter(
    {
      _layout: Root,
      index: () => null,
      over: () => null,
      journal: JournalScreen,
      note: () => null,
      statistics: StatisticsScreen,
      'reasons-and-plans': ReasonsAndPlansScreen,
      reason: () => <ReasonScreen idParam={undefined} />,
    },
    { initialUrl },
  );
  await pass();
}

async function leaveAndComeBack() {
  await act(async () => router.push('/over'));
  await pass();
  await act(async () => router.back());
  await pass(0);
}

const failed = async () => err('storage-failed' as const);
const retry = () => screen.queryByRole('button', { name: 'Try again' });

async function pressRetry() {
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await pass();
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  storage = unwrap(await openStorage(createFakeStorage().deps));
  const note = unwrap(parseNoteContent({ title: 'A long walk', body: 'By the water.' }));
  unwrap(await storage.journal.create({ at: NOW, day: 20_805, offset: 0 }, note));
  const text = unwrap(parseCustomText('Read at night'));
  unwrap(await storage.profile.saveReason(null, { kind: 'custom', text }));
  unwrap(await storage.urges.finish(unwrap(await storage.urges.start(NOW)), NOW + 1, 'held'));
  announced = [];
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation((message) => void announced.push(message));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe.each([
  {
    url: '/journal',
    notice: 'The journal may be out of date.',
    kept: /A long walk/,
    breakReads: () => jest.spyOn(storage.journal, 'list').mockImplementation(failed),
  },
  {
    url: '/statistics',
    notice: 'Your statistics may be out of date.',
    kept: /^You held on once/,
    breakReads: () => jest.spyOn(storage.statistics, 'read').mockImplementation(failed),
  },
  {
    url: '/reasons-and-plans',
    notice: 'Your reasons and plans may be out of date.',
    kept: 'Read at night',
    breakReads: () => jest.spyOn(storage.profile, 'loadEntries').mockImplementation(failed),
  },
])('$url', ({ url, notice, kept, breakReads }) => {
  it('keeps what it shows when reading again fails, says so, and tries again', async () => {
    await open(url);
    expect(screen.getByText(kept)).toBeOnTheScreen();
    expect(screen.queryByText(notice)).toBeNull();

    const broken = breakReads();
    await leaveAndComeBack();
    expect(screen.getByRole('alert')).toHaveTextContent(notice);
    expect(screen.getByText(kept)).toBeOnTheScreen();
    expect(announced).toEqual([notice]);

    await pressRetry();
    expect(broken).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('alert')).toHaveTextContent(notice);
    expect(screen.getByText(kept)).toBeOnTheScreen();
    // The answer to the tap, heard again.
    expect(announced).toEqual([notice, notice]);

    broken.mockRestore();
    await pressRetry();
    expect(screen.queryByText(notice)).toBeNull();
    expect(retry()).toBeNull();
    expect(screen.getByText(kept)).toBeOnTheScreen();
    expect(announced).toEqual([notice, notice]);
  });
});

it('opens nothing for a tap meant for what the notice has just moved', async () => {
  await open('/reasons-and-plans');
  jest.spyOn(storage.profile, 'loadEntries').mockImplementation(failed);
  await leaveAndComeBack();
  const reason = () => screen.getByRole('button', { name: 'Read at night' });
  await touch(reason());
  await pass();
  expect(screen).toHavePathname('/reasons-and-plans');
  await touch(reason());
  await pass();
  expect(screen).toHavePathname('/reason');
});

it('leaves someone who is writing a reason in peace, with their words', async () => {
  await open('/reason');
  const field = () => screen.getByDisplayValue('Sleep without my ph');
  await fireEvent.changeText(screen.getByLabelText('Write another reason'), 'Sleep without my ph');
  jest.spyOn(storage.profile, 'loadEntries').mockImplementation(failed);
  await leaveAndComeBack();
  expect(field()).toBeOnTheScreen();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(retry()).toBeNull();
  expect(announced).toEqual([]);
});
