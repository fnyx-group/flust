import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { I18nextProvider } from 'react-i18next';
import { AccessibilityInfo, AppState, Linking } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import type { LapseRecord } from '@/domain/lapse';
import { localDayNumber } from '@/domain/local-time';
import { EMPTY_DRAFT } from '@/domain/onboarding';
import { NO_ANSWERS } from '@/domain/reminder-suggestion';
import { DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders';
import { err } from '@/domain/result';
import { MS_PER_DAY, MS_PER_HOUR } from '@/domain/time';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { onReminderSyncRequest } from '@/features/reminders/sync-requests';
import { SessionContext, type Session } from '@/features/session/session-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { StatisticsScreen } from '@/features/statistics/statistics-screen';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The suggestion on the statistics screen, over the real database.

const GRANTED = { granted: true, canAskAgain: true, neverAsked: false };
const NEVER_ASKED = { granted: false, canAskAgain: true, neverAsked: true };
const REFUSED = { granted: false, canAskAgain: false, neverAsked: false };
const mockPhone = { permission: GRANTED, answer: GRANTED, asked: 0 };
jest.mock('@/features/reminders/notifier', () => ({
  notifier: {
    getPermission: async () => mockPhone.permission,
    requestPermission: async () => {
      mockPhone.asked += 1;
      mockPhone.permission = mockPhone.answer;
      return mockPhone.answer;
    },
  },
}));
jest.mock('@/data/native', () => ({}));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 1_000 } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const i18n = createI18n('en');
// Noon on a Wednesday, on the clock of the phone.
const NOW = new Date(2026, 4, 20, 12).getTime();
const sundayEvening = (week: number) => new Date(2026, 4, 17 - 7 * week, 21).getTime();
const today = () => localDayNumber(NOW, deviceOffsetAt);
const lock = {
  locked: false,
  withSystemScreen: <T,>(task: () => Promise<T>) => task(),
} as LockApi;
const QUESTION = 'Would you like a reminder just before, on Sundays at 19:30?';
const ACCEPTED = "Done. Your reminder is in flust's settings, under Reminders.";
const BLOCKED = 'Notifications from flust are blocked.';
const HARDER_HOURS = { on: true, weekday: 1, minute: 19 * 60 + 30 };
let storage: Storage;

const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(1_000);
  });

async function open(latestLapse: LapseRecord | null = null) {
  const session = {
    journey: journeyOf(NOW - 100 * MS_PER_DAY),
    draft: EMPTY_DRAFT,
    unlockedRanks: [],
    announcedSeal: 0,
    latestLapse,
    checkIns: [],
  } as unknown as Session;
  const Wrapper = ({ children }: PropsWithChildren) => (
    <I18nextProvider i18n={i18n}>
      <LockContext value={lock}>
        <StorageContext value={storage}>
          <SessionContext value={session}>{children}</SessionContext>
        </StorageContext>
      </LockContext>
    </I18nextProvider>
  );
  await renderRouter(
    { statistics: StatisticsScreen },
    { initialUrl: '/statistics', wrapper: Wrapper },
  );
  await settle();
}

async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
}

const reminders = async () => unwrap(await storage.reminders.load());
const answers = async () => unwrap(await storage.reminders.loadAnswers());

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  Object.assign(mockPhone, { permission: GRANTED, answer: GRANTED, asked: 0 });
  storage = unwrap(await openStorage(createFakeStorage().deps));
  for (const week of [0, 1, 2, 3]) {
    const id = unwrap(await storage.urges.start(sundayEvening(week)));
    unwrap(await storage.urges.finish(id, sundayEvening(week) + MS_PER_HOUR, 'held'));
  }
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('says what it counted, and turns the reminder on after a yes', async () => {
  const sync = jest.fn();
  const stop = onReminderSyncRequest(sync);
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  await open();
  expect(
    screen.getByText("On Sundays, it's often harder between 20:00 and midnight."),
  ).toBeOnTheScreen();
  expect(screen.getByText(/^4 of the last 8 weeks, based on/)).toBeOnTheScreen();
  expect(mockPhone.asked).toBe(0);

  await press('Yes, please');
  stop();
  expect(await reminders()).toEqual({ ...DEFAULT_REMINDER_SETTINGS, harderHours: HARDER_HOURS });
  expect(await answers()).toEqual({ answered: [{ weekday: 1, slot: 5 }], day: today() });
  expect(sync).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(QUESTION)).toBeNull();
  expect(screen.getByText(ACCEPTED)).toBeOnTheScreen();
  expect(announce).toHaveBeenCalledWith(ACCEPTED);
  expect(mockPhone.asked).toBe(0);
});

it('remembers a no, and does not ask again', async () => {
  await open();
  await press('No, thanks');
  expect(screen.queryByText(QUESTION)).toBeNull();
  expect(await reminders()).toEqual(DEFAULT_REMINDER_SETTINGS);
  expect(await answers()).toEqual({ answered: [{ weekday: 1, slot: 5 }], day: today() });

  await screen.unmount();
  await open();
  expect(screen.queryByText(QUESTION)).toBeNull();
});

it('asks for notifications only after a yes, and brings back no other reminder', async () => {
  mockPhone.permission = NEVER_ASKED;
  unwrap(await storage.reminders.save({ ...DEFAULT_REMINDER_SETTINGS, ranks: true }));
  await open();
  expect(mockPhone.asked).toBe(0);
  await press('Yes, please');
  expect(mockPhone.asked).toBe(1);
  expect(await reminders()).toEqual({ ...DEFAULT_REMINDER_SETTINGS, harderHours: HARDER_HOURS });
});

it('adds nothing once notifications are refused, and leads to the settings', async () => {
  mockPhone.permission = NEVER_ASKED;
  mockPhone.answer = REFUSED;
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  const listen = jest.spyOn(AppState, 'addEventListener');
  await open();
  await press('Yes, please');
  expect(screen.getByRole('alert')).toHaveTextContent(BLOCKED);
  expect(await reminders()).toEqual(DEFAULT_REMINDER_SETTINGS);
  expect(await answers()).toEqual(NO_ANSWERS);
  await press('Open settings');
  expect(settings).toHaveBeenCalledTimes(1);

  // The system would show nothing more, until it is allowed there.
  await press('Yes, please');
  expect(mockPhone.asked).toBe(1);
  mockPhone.permission = GRANTED;
  await act(async () => {
    for (const [, listener] of listen.mock.calls) listener('active');
  });
  await settle();
  expect(screen.queryByText(BLOCKED)).toBeNull();
  await press('Yes, please');
  expect((await reminders()).harderHours).toEqual(HARDER_HOURS);
});

it('says when the yes was not stored, and takes it again', async () => {
  jest.spyOn(storage.reminders, 'saveAnswers').mockResolvedValueOnce(err('storage-failed'));
  await open();
  await press('Yes, please');
  expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
  expect(await reminders()).toEqual(DEFAULT_REMINDER_SETTINGS);
  await press('Yes, please');
  expect(screen.getByText(ACCEPTED)).toBeOnTheScreen();
});

it('says when the no was not stored, and keeps the card to take it again', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  jest.spyOn(storage.reminders, 'saveAnswers').mockResolvedValueOnce(err('storage-failed'));
  await open();
  await press('No, thanks');
  expect(screen.getByText(QUESTION)).toBeOnTheScreen();
  expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
  expect(announce).toHaveBeenCalledWith("That wasn't saved. Try again.");
  expect(await answers()).toEqual(NO_ANSWERS);
  await press('No, thanks');
  expect(screen.queryByText(QUESTION)).toBeNull();
  expect((await answers()).answered).toHaveLength(1);
});

it('stays quiet in the hours after a lapse is logged', async () => {
  const at = NOW - MS_PER_HOUR;
  await open({ id: 1, at, recordedAt: at });
  expect(screen.getByText('Harder hours')).toBeOnTheScreen();
  expect(screen.queryByText(QUESTION)).toBeNull();
});

it('suggests nothing when the reminders cannot be read', async () => {
  jest.spyOn(storage.reminders, 'load').mockResolvedValue(err('storage-failed'));
  await open();
  expect(screen.queryByText(QUESTION)).toBeNull();
});
