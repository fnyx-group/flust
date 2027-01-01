import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { parseCheckInNote, type CheckIn } from '@/domain/check-in';
import { localDayNumber } from '@/domain/local-time';
import { err } from '@/domain/result';
import { MS_PER_DAY, MS_PER_HOUR } from '@/domain/time';
import { CheckInScreen } from '@/features/check-in/check-in-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { SessionContext, type Session } from '@/features/session/session-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { pressAtOnce } from '@test/at-once';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The check-in over the real database and navigation: what it saves, and what the session gets.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 1_000 } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const NOW = Date.UTC(2026, 11, 28, 12);
const TODAY = localDayNumber(NOW, deviceOffsetAt);
const FAILED = "That wasn't saved. Try again.";
const english = createI18n('en');
const lock = { locked: false } as LockApi;
const setCheckIn = jest.fn();
let storage: Storage;

const pass = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(500);
  });

async function press(role: 'button' | 'radio' | 'checkbox', name: string) {
  await fireEvent.press(screen.getByRole(role, { name }));
  await pass();
}

const stored = async () => unwrap(await storage.checkIns.since(0));

async function open(checkIns: readonly CheckIn[] = []) {
  const session = { checkIns, setCheckIn } as Partial<Session> as Session;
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
  await renderRouter(
    {
      _layout: { unstable_settings: { anchor: 'index' }, default: Root },
      index: () => null,
      'check-in': CheckInScreen,
    },
    { initialUrl: '/check-in' },
  );
  await pass();
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  setCheckIn.mockClear();
  storage = unwrap(await openStorage(createFakeStorage().deps));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('saves the answers, gives them to the session, then closes', async () => {
  await open();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  await press('radio', '4 out of 5');
  await press('radio', 'Light');
  await press('checkbox', 'Stress');
  await fireEvent.changeText(screen.getByLabelText('Note, optional'), 'A long walk');
  await press('button', 'Save');

  const [checkIn, ...others] = await stored();
  expect(others).toHaveLength(0);
  expect(checkIn).toMatchObject({
    day: TODAY,
    mood: 4,
    urge: 'light',
    context: ['stress'],
    note: 'A long walk',
  });
  // Home, the reminders and the low mood card read the session.
  expect(setCheckIn.mock.calls).toEqual([[checkIn]]);
  expect(screen).toHavePathname('/');
});

it('keeps every moment when they are tapped faster than the screen is drawn', async () => {
  await open();
  await press('radio', '4 out of 5');
  await press('radio', 'Light');
  const moment = (name: string) => screen.getByRole('checkbox', { name });
  await pressAtOnce(moment('Stress'), moment('Boredom'));
  await press('button', 'Save');
  expect(await stored()).toMatchObject([{ context: ['stress', 'boredom'] }]);
});

it('saves the last choice when "Save" comes before it is drawn', async () => {
  await open();
  await press('radio', '4 out of 5');
  await press('radio', 'Light');
  await pressAtOnce(
    screen.getByRole('radio', { name: '2 out of 5' }),
    screen.getByRole('checkbox', { name: 'Stress' }),
    screen.getByRole('button', { name: 'Save' }),
  );
  await pass();
  expect(await stored()).toMatchObject([{ mood: 2, urge: 'light', context: ['stress'] }]);
});

it("opens on today's answers, and changes them in place", async () => {
  const answers = {
    mood: 2,
    urge: 'strong',
    context: ['boredom'],
    note: unwrap(parseCheckInNote('Tired')),
  } as const;
  const before = unwrap(await storage.checkIns.save(TODAY, NOW - MS_PER_HOUR, answers));
  await open([before]);
  expect(screen.getByRole('radio', { name: '2 out of 5' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Strong' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Boredom' })).toBeChecked();
  expect(screen.getByLabelText('Note, optional')).toHaveDisplayValue('Tired');

  await press('radio', '3 out of 5');
  await press('button', 'Save');
  expect(await stored()).toEqual([{ ...before, mood: 3, updatedAt: expect.any(Number) }]);
  expect(setCheckIn).toHaveBeenCalledTimes(1);
});

it('starts empty the day after', async () => {
  const answers = { mood: 2, urge: 'strong', context: [], note: null } as const;
  const yesterday = unwrap(await storage.checkIns.save(TODAY - 1, NOW - MS_PER_DAY, answers));
  await open([yesterday]);
  expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
});

it('says that a save failed, keeps the answers, and saves at the next try', async () => {
  jest.spyOn(storage.checkIns, 'save').mockResolvedValueOnce(err('storage-failed'));
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await open();
  await press('radio', '4 out of 5');
  await press('radio', 'None');
  await fireEvent.changeText(screen.getByLabelText('Note, optional'), 'A long walk');
  await press('button', 'Save');

  expect(screen.getByRole('alert')).toHaveTextContent(FAILED);
  expect(announce).toHaveBeenCalledWith(FAILED);
  expect(screen).toHavePathname('/check-in');
  expect(setCheckIn).not.toHaveBeenCalled();
  expect(await stored()).toEqual([]);
  expect(screen.getByLabelText('Note, optional')).toHaveDisplayValue('A long walk');

  await press('button', 'Save');
  expect(await stored()).toMatchObject([{ mood: 4, urge: 'none', note: 'A long walk' }]);
  expect(screen).toHavePathname('/');
});
