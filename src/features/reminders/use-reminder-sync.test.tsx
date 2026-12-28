import { act, renderHook } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import type { CheckIn } from '@/domain/check-in';
import { anyReminderOn, DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders';
import { MS_PER_DAY } from '@/domain/time';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { askForNotifications } from '@/features/reminders/ask-for-notifications';
import type { NotificationPermission } from '@/features/reminders/notifier-types';
import { pauseReminderSync, requestReminderSync } from '@/features/reminders/sync-requests';
import { useReminderSync } from '@/features/reminders/use-reminder-sync';
import { SessionContext, type Session } from '@/features/session/session-context';
import { StorageContext } from '@/features/storage/storage-context';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { NO_PROTECTION_SETTINGS } from '@test/protection';

// The hook below the session, over the real database and a stand-in for the system's notifications.

const NEVER_ASKED = { granted: false, canAskAgain: true, neverAsked: true };
const REFUSED = { granted: false, canAskAgain: true, neverAsked: false };
const GRANTED = { granted: true, canAskAgain: false, neverAsked: false };

const mockPhone = {
  permission: GRANTED as NotificationPermission,
  // What the person answers to the prompt, or null when it never answers.
  answer: GRANTED as NotificationPermission | null,
  give: (_answer: NotificationPermission) => undefined as void,
  requests: 0,
  plans: [] as number[],
  cleared: 0,
};

jest.mock('@/data/native', () => ({ errorLog: { record: async () => undefined } }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));
jest.mock('@/features/reminders/notifier', () => ({
  notifier: {
    getPermission: async () => mockPhone.permission,
    requestPermission: () => {
      mockPhone.requests += 1;
      const { answer } = mockPhone;
      // As on Android: asked, and so refused, from the moment the prompt shows.
      mockPhone.permission = { granted: false, canAskAgain: true, neverAsked: false };
      if (answer === null) return new Promise((resolve) => void (mockPhone.give = resolve));
      mockPhone.permission = answer;
      return Promise.resolve(answer);
    },
    describe: async () => undefined,
    replace: async (plan: unknown[]) => void mockPhone.plans.push(plan.length),
    clearDelivered: async () => void (mockPhone.cleared += 1),
  },
}));

const NOW = Date.UTC(2026, 11, 28, 9);
const JOURNEY = journeyOf(NOW - 3 * MS_PER_DAY);
const ON = { ...DEFAULT_REMINDER_SETTINGS, checkIn: { on: true, minute: 20 * 60 }, ranks: true };

const SESSION: Session = {
  journey: JOURNEY,
  latestLapse: null,
  checkIns: [],
  unlockedRanks: [],
  announcedSeal: 0,
} as Partial<Session> as Session;

let phone: ReturnType<typeof createFakeStorage>;
let storage: Storage;
let systemScreens = 0;

const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(10);
  });

// Mounted under the providers of the root layout, which the test can change.
async function mount(locked = false) {
  let change: {
    setLocked: (locked: boolean) => void;
    setSession: (session: Session) => void;
  } | null = null;
  function Providers({ children }: { children: ReactNode }) {
    const [isLocked, setLocked] = useState(locked);
    const [session, setSession] = useState(SESSION);
    change = { setLocked, setSession };
    const lock = {
      locked: isLocked,
      withSystemScreen: (task: () => Promise<unknown>) => {
        systemScreens += 1;
        return task();
      },
    } as Partial<LockApi> as LockApi;
    return (
      <LockContext value={lock}>
        <StorageContext value={storage}>
          <SessionContext value={session}>{children}</SessionContext>
        </StorageContext>
      </LockContext>
    );
  }
  const hook = await renderHook(() => useReminderSync(), { wrapper: Providers });
  await settle();
  return {
    ...hook,
    setSession: async (next: Partial<Session>) => {
      await act(async () => change?.setSession({ ...SESSION, ...next }));
      await settle();
    },
    setLocked: async (next: boolean) => {
      await act(async () => change?.setLocked(next));
      await settle();
    },
  };
}

const storedOn = async () => anyReminderOn(unwrap(await storage.reminders.load()));

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  Object.assign(AppState, { currentState: 'active' });
  Object.assign(mockPhone, {
    permission: GRANTED,
    answer: GRANTED,
    requests: 0,
    plans: [],
    cleared: 0,
  });
  systemScreens = 0;
  phone = createFakeStorage();
  storage = unwrap(await openStorage(phone.deps));
  unwrap(
    await storage.onboarding.complete({
      journey: JOURNEY,
      reasons: [],
      riskMoments: [],
      plans: [],
      ...NO_PROTECTION_SETTINGS,
    }),
  );
  unwrap(await storage.reminders.save(ON));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// A backup restored on a new phone brings its reminders without the permission: they used to go off
// without a word.
describe('reminders on, on a phone that was never asked', () => {
  beforeEach(() => {
    mockPhone.permission = NEVER_ASKED;
  });

  it('asks once, as a system screen, then plans them', async () => {
    await mount();

    expect(mockPhone.requests).toBe(1);
    expect(systemScreens).toBe(1);
    expect(await storedOn()).toBe(true);
    expect(mockPhone.plans.at(-1)).toBeGreaterThan(1);
  });

  it('turns them off when the person refuses, and never asks again', async () => {
    mockPhone.answer = REFUSED;
    const first = await mount();
    expect(await storedOn()).toBe(false);
    await first.unmount();

    unwrap(await storage.reminders.save(ON));
    await mount();
    expect(mockPhone.requests).toBe(1);
    expect(await storedOn()).toBe(false);
  });

  it('keeps them on through every sync while the prompt is up, then plans them once allowed', async () => {
    mockPhone.answer = null;
    await mount();
    for (let time = 0; time < 3; time += 1) {
      requestReminderSync();
      await settle();
    }
    expect(await storedOn()).toBe(true);
    expect(mockPhone.plans).toEqual([]);

    mockPhone.permission = GRANTED;
    mockPhone.give(GRANTED);
    await settle();
    expect(await storedOn()).toBe(true);
    expect(mockPhone.plans.at(-1)).toBeGreaterThan(1);
    expect(mockPhone.requests).toBe(1);
  });

  it('asks again after flust was killed with the prompt up, and turns nothing off', async () => {
    mockPhone.answer = null;
    const killed = await mount();
    await killed.unmount();
    storage = unwrap(await openStorage(phone.deps));
    expect(await storedOn()).toBe(true);

    mockPhone.answer = GRANTED;
    await mount();
    expect(mockPhone.requests).toBe(2);
    expect(await storedOn()).toBe(true);
    expect(mockPhone.plans.at(-1)).toBeGreaterThan(1);
  });

  it('waits until flust is in front', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: () => undefined };
    });
    Object.assign(AppState, { currentState: 'background' });
    await mount();
    expect(mockPhone.requests).toBe(0);

    await act(async () => listeners.forEach((listener) => listener('active')));
    await settle();
    expect(mockPhone.requests).toBe(1);
  });

  it('waits until flust is unlocked', async () => {
    const { setLocked } = await mount(true);
    expect(mockPhone.requests).toBe(0);
    expect(await storedOn()).toBe(true);

    await setLocked(false);
    expect(mockPhone.requests).toBe(1);
  });

  // The switch of a reminder can open the prompt before this hook does.
  it('takes the prompt of a screen for its own, and asks no second time', async () => {
    mockPhone.answer = null;
    const { setLocked } = await mount(true);
    const lock = { withSystemScreen: <T,>(task: () => Promise<T>) => task() };
    const answer = askForNotifications(storage, lock);
    await settle();
    requestReminderSync();
    await setLocked(false);
    expect(await storedOn()).toBe(true);

    mockPhone.give(REFUSED);
    await answer;
    await settle();
    expect(mockPhone.requests).toBe(1);
    expect(await storedOn()).toBe(false);
  });

  // An erase waits for the plan being made.
  it('holds nothing up while the prompt has no answer, and does not ask twice', async () => {
    mockPhone.answer = null;
    const { setLocked } = await mount();
    requestReminderSync();
    await setLocked(true);
    await setLocked(false);
    expect(mockPhone.requests).toBe(1);

    let resumed = false;
    void pauseReminderSync().then((resume) => {
      resume();
      resumed = true;
    });
    await settle();
    expect(resumed).toBe(true);
  });
});

// Nothing runs in the background: a plan made before one of these would remind of what is done, or
// miss what is new.
describe('plans the reminders again', () => {
  const at = NOW - 1000;
  const CHECK_IN: CheckIn = {
    day: 20_815,
    recordedAt: at,
    updatedAt: at,
    mood: 3,
    urge: 'none',
    context: [],
    note: null,
  };

  it.each<[string, Partial<Session>]>([
    ['a lapse', { journey: journeyOf(NOW - 3 * MS_PER_DAY, [at]) }],
    ['the undo of a lapse', { latestLapse: { id: 1, at, recordedAt: at } }],
    ['a check-in', { checkIns: [CHECK_IN] }],
    ['a new rank', { unlockedRanks: ['novice'] }],
    ['a new yearly seal', { announcedSeal: 2 }],
  ])('after %s', async (_, change) => {
    const { setSession } = await mount();
    const before = mockPhone.plans.length;
    await setSession({});
    expect(mockPhone.plans).toHaveLength(before);
    await setSession(change);
    expect(mockPhone.plans).toHaveLength(before + 1);
  });

  it('on each return to the app, and clears the ones delivered', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: () => void listeners.splice(listeners.indexOf(listener), 1) };
    });
    const { unmount } = await mount();
    const plans = mockPhone.plans.length;
    const { cleared } = mockPhone;
    const go = async (state: AppStateStatus) => {
      for (const listener of [...listeners]) listener(state);
      await settle();
    };

    await go('background');
    expect(mockPhone.plans).toHaveLength(plans);
    await go('active');
    expect(mockPhone.plans).toHaveLength(plans + 1);
    expect(mockPhone.cleared).toBe(cleared + 1);

    await unmount();
    expect(listeners).toHaveLength(0);
  });

  it('when a screen asks for it', async () => {
    await mount();
    const before = mockPhone.plans.length;
    requestReminderSync();
    await settle();
    expect(mockPhone.plans).toHaveLength(before + 1);
  });
});

it('plans nothing before the journey has started', async () => {
  const { setSession } = await mount();
  const before = mockPhone.plans.length;
  await setSession({ journey: null });
  expect(mockPhone.plans).toHaveLength(before);
});

it('never asks a phone where it was refused, and stores the reminders as off', async () => {
  mockPhone.permission = REFUSED;
  await mount();

  expect(mockPhone.requests).toBe(0);
  expect(await storedOn()).toBe(false);
});
