import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState, Platform } from 'react-native';

import { openStorage } from '@/data/open-storage';
import type { NativeScreenTime } from '@/data/screen-time-bridge';
import type { StorageService } from '@/data/storage-service';
import { NOTHING, type BlockedItems } from '@/domain/app-blocks';
import { FILTER_WAIT_MS, FULL_REQUEST_MS } from '@/domain/filter-request';
import type { ScreenTimeState } from '@/domain/screen-time';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/domain/time';
import { ASKING_SHOWN_MS, DOUBT_READS, DOUBT_STEP_MS } from '@/features/filter/screen-time-keeper';
import { SEEN_MS } from '@/features/filter/use-last-failure';
import type { DeviceSecurity } from '@/features/lock/local-auth';
import { UNANSWERED_MS } from '@/features/lock/unanswered';
import { createEraseSteps, STEP_LIMIT_MS, type EraseSteps } from '@/lib/erase-steps';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeScreenTime, hold, type FakePhone } from './fakes/fake-screen-time';
import { createFakeStorage } from './fakes/fake-storage';
import { seedJourney } from './seed';

// Whole journeys with the iPhone filter, the blocked apps and the kept apps, through the real app:
// every route, every gate and the real database, over a stand-in for the phone that follows what
// Apple documents (test/fakes/fake-screen-time.ts). A test that names a possibility covers a
// behavior Apple does not document, which docs/development/manual-checklist.md checks on a real
// iPhone.

const mockApp: {
  module: NativeScreenTime | null;
  elapsed: number;
  marker: boolean;
  steps: EraseSteps;
  service: StorageService | null;
  backup: Uint8Array | null;
  tapReminder: (route: '/' | '/check-in') => void;
  security: DeviceSecurity;
} = {
  module: null,
  elapsed: 3_600_000,
  marker: false,
  steps: createEraseSteps(),
  service: null,
  backup: null,
  tapReminder: () => undefined,
  security: { kind: 'none' },
};
type MockStorageArgument = Parameters<StorageService['commitRestore']>[0];
type MockLockArgument = Parameters<StorageService['prepareRestore']>[0];

jest.mock('@/data/native', () => ({
  storageService: {
    open: () => mockApp.service?.open(),
    reset: (storage: MockStorageArgument | null) => mockApp.service?.reset(storage),
    prepareRestore: (storage: MockLockArgument, plain: Uint8Array) =>
      mockApp.service?.prepareRestore(storage, plain),
    commitRestore: (storage: MockStorageArgument) => mockApp.service?.commitRestore(storage),
  },
  eraseMarker: {
    exists: async () => mockApp.marker,
    write: async () => void (mockApp.marker = true),
    remove: async () => void (mockApp.marker = false),
  },
  eraseFilter: () =>
    jest
      .requireActual<typeof import('@/data/native/screen-time-filter')>(
        '@/data/native/screen-time-filter',
      )
      .eraseFilter(),
  eraseSteps: {
    run: (step: () => Promise<unknown>) => mockApp.steps.run(step),
    unfinished: () => mockApp.steps.unfinished(),
  },
  errorLog: {
    record: async () => undefined,
    entries: async () => [],
    clear: async () => ({ ok: true, value: undefined }),
    pause: () => () => undefined,
  },
  launchGuard: { begin: async () => 'normal', finish: async () => true },
  cipherLibrary: () => null,
}));
jest.mock('expo', () => {
  const actual = jest.requireActual<typeof import('expo')>('expo');
  return {
    ...actual,
    requireOptionalNativeModule: (name: string) =>
      name === 'FlustFilter' ? mockApp.module : actual.requireOptionalNativeModule(name),
  };
});
jest.mock('@/features/reminders/notifier', () => ({
  notifier: {
    getPermission: async () => ({ granted: false, canAskAgain: false }),
    describe: async () => undefined,
    replace: async () => undefined,
    clearDelivered: async () => undefined,
    takeLaunchTap: async () => null,
    onTap: (listener: (typeof mockApp)['tapReminder']) => {
      mockApp.tapReminder = listener;
      return () => undefined;
    },
  },
}));
jest.mock('@/data/native/backup-native', () => ({
  // The phone's file and its encryption are not what these journeys are about.
  backupNative: { pickBackup: async () => mockApp.backup, open: async () => mockApp.backup },
}));
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => mockApp.elapsed },
}));
jest.mock('@/features/lock/local-auth', () => ({
  authenticateHoweverLate: async () => 'success',
  deviceSecurity: async () => mockApp.security,
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hideAsync: async () => undefined,
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('@expo-google-fonts/inter-tight/400Regular', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/500Medium', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/600SemiBold', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/700Bold', () => ({}));
// The usual stand-in for a modal never says that it is gone, which the filter waits for.
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  function MockModal({ visible, onDismiss, children }: MockModalProps) {
    useEffect(() => {
      if (!visible) return;
      return () => void Promise.resolve().then(() => onDismiss?.());
    }, [visible, onDismiss]);
    return visible ? children : null;
  }
  return { __esModule: true, default: MockModal };
});

type MockModalProps = {
  visible: boolean;
  onDismiss?: () => void;
  children: React.ReactNode;
};

const { createStorageService } =
  jest.requireActual<typeof import('@/data/storage-service')>('@/data/storage-service');

const CERTAIN_MS = DOUBT_READS * DOUBT_STEP_MS;
const HELD = { authorization: 'approved', policy: 'current' } as const;
const ASKED = 'flust asked for access to Screen Time and is waiting for the answer.';
const CANNOT_CONFIRM_OFF = "flust can't confirm that the filter is off.";
const MAY_RETURN = 'It can come back if you give flust access to Screen Time again.';
const CANNOT_CONFIRM = "flust can't confirm that the filter is protecting.";
const FILTER_LEFT =
  "flust couldn't remove everything from Screen Time. Apple's filter, app blocking or the setting that keeps apps from being deleted may still be on.";
const NOW = Date.UTC(2026, 11, 22, 12);

const pass = (ms: number) =>
  act(async () => {
    mockApp.elapsed += ms;
    await jest.advanceTimersByTimeAsync(ms);
  });

let listeners: ((state: string) => void)[] = [];

type Phone = FakePhone & { storage: ReturnType<typeof createFakeStorage> };
type OpenStorage = Extract<Awaited<ReturnType<StorageService['open']>>, { ok: true }>['value'];

// Another connection to the phone's data, while flust runs or not.
async function withStorage<T>(phone: Phone, task: (open: OpenStorage) => Promise<T>) {
  const open = unwrap(await openStorage(phone.storage.deps));
  try {
    return await task(open);
  } finally {
    await open.close();
  }
}

// A phone with a journey, and a filter that the person wants when the store holds it.
async function newPhone(state: Partial<ScreenTimeState> = {}): Promise<Phone> {
  const { phone, native } = createFakeScreenTime(state);
  const own = Object.assign(phone, { storage: createFakeStorage() });
  mockApp.module = native;
  mockApp.marker = false;
  // A phone that never had the filter on keeps no choice.
  await withStorage(own, async (open) => {
    if (state.policy === 'current') unwrap(await open.filter.saveWanted(true));
  });
  await seedJourney(own.storage, journeyOf(NOW));
  return own;
}

const savedChoice = async (phone: Phone) =>
  unwrap(await withStorage(phone, (open) => open.filter.loadWanted()));
const backupOf = async (phone: Phone) =>
  unwrap(await withStorage(phone, (open) => open.backup.snapshot(NOW)));

let running = false;

// One run of flust. Each one is another process, with its own storage service.
async function launch(phone: Phone, url: Href) {
  if (running) await screen.unmount();
  running = true;
  listeners = [];
  mockApp.steps = createEraseSteps();
  mockApp.service = createStorageService(phone.storage.deps, undefined, mockApp.steps);
  await renderRouter('./src/app');
  await pass(0);
  // From home, as a link opens no screen (src/app/+native-intent.tsx).
  if (url !== '/') await act(async () => router.push(url));
  await pass(0);
}

async function relaunch(phone: Phone, settlesAfter: number | 'never', url: Href) {
  mockApp.module = phone.relaunch({ settlesAfter });
  await launch(phone, url);
}

const become = (state: string) =>
  act(async () => [...listeners].forEach((listener) => listener(state)));
const comeBack = () => become('active');
const theSwitch = () => screen.getByRole('switch', { name: 'Filter' });
const filterRow = () => screen.getByRole('button', { name: /^Filter, / });
const chip = () => screen.queryByRole('button', { name: /^(Filter inactive|Check the filter)$/ });

async function press(name: string) {
  const found = screen.getAllByText(name);
  await fireEvent.press(found[found.length - 1] as NonNullable<(typeof found)[0]>);
  await pass(0);
}

async function turnOnFromTheSwitch() {
  await fireEvent.press(theSwitch());
  await pass(0);
  await press('Turn on');
}

async function waitThenTurnOff() {
  await fireEvent.press(theSwitch());
  await pass(0);
  expect(screen.getByLabelText('You can confirm in 20 min.')).toBeOnTheScreen();
  await pass(FILTER_WAIT_MS - MS_PER_MINUTE);
  expect(screen.queryByText('Confirm')).toBeNull();
  await pass(MS_PER_MINUTE);
  await press('Confirm');
  await press('Turn off');
}

// Turns the filter off from its screen, as anyone has to.
async function expectTheWait(phone: Phone) {
  await waitThenTurnOff();
  expect(phone.policy).toBe('none');
  expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
}

beforeEach(() => {
  running = false;
  mockApp.security = { kind: 'none' };
  jest.useFakeTimers({ now: NOW });
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener as (state: string) => void);
    return { remove: () => void (listeners = listeners.filter((one) => one !== listener)) };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('turns on after one dialog, and the settings and home follow', async () => {
  const phone = await newPhone();
  await launch(phone, '/filter');
  await turnOnFromTheSwitch();
  expect(phone.dialogs).toBe(1);
  expect(phone.policy).toBe('current');
  expect(screen.getByText('The filter is on.')).toBeOnTheScreen();

  await relaunch(phone, 0, '/settings');
  await pass(CERTAIN_MS);
  expect(filterRow()).toHaveTextContent('FilterOn');
  expect(phone.dialogs).toBe(1);
});

// Apple says that the status starts at not determined in each run. Whether it then settles without
// a request is not documented: both cases follow.
describe('after a relaunch', () => {
  it('says nothing wrong when the access is confirmed late', async () => {
    const phone = await newPhone(HELD);
    await relaunch(phone, CERTAIN_MS - DOUBT_STEP_MS / 2, '/');
    for (let step = 0; step < CERTAIN_MS; step += DOUBT_STEP_MS / 2) {
      expect(chip()).toBeNull();
      await pass(DOUBT_STEP_MS / 2);
    }
    expect(chip()).toBeNull();
    await relaunch(phone, DOUBT_STEP_MS, '/filter');
    expect(screen.getByText('Checking the filter.')).toBeOnTheScreen();
    await pass(CERTAIN_MS);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(phone.calls).not.toContain('requestAuthorization');
  });

  it('says that it cannot confirm the filter when the status never settles, then asks after a tap', async () => {
    const phone = await newPhone(HELD);
    await relaunch(phone, 'never', '/');
    await pass(CERTAIN_MS);
    expect(chip()).toHaveTextContent('Check the filter');
    await relaunch(phone, 'never', '/settings');
    await pass(CERTAIN_MS);
    expect(filterRow()).toHaveTextContent('FilterNeeds checking');

    await relaunch(phone, 'never', '/filter');
    await pass(CERTAIN_MS);
    expect(screen.getByText(CANNOT_CONFIRM)).toBeOnTheScreen();
    expect(screen.getByText(/^The filter's setting is still there/)).toBeOnTheScreen();
    expect(theSwitch()).toBeChecked();
    expect(phone.calls).not.toContain('requestAuthorization');

    await press('Check access');
    expect(
      screen.getAllByText(/While it is on, you can't use private browsing in Safari/),
    ).toHaveLength(2);
    expect(phone.calls).not.toContain('requestAuthorization');
    await press('Turn on');
    // Apple says that it does not ask again a person who gave the access.
    expect(phone.dialogs).toBe(0);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
  });

  it('does not take the filter for removed when the store cannot be read before the status settles', async () => {
    const phone = await newPhone(HELD);
    Object.assign(phone.withoutAccess, { reads: false, clears: false });
    await relaunch(phone, 'never', '/filter');
    await pass(CERTAIN_MS);
    expect(screen.getByText(CANNOT_CONFIRM)).toBeOnTheScreen();
    expect(screen.getByText("flust can't confirm its access to Screen Time.")).toBeOnTheScreen();
  });

  it('says that it cannot tell while Screen Time takes longer than its limit', async () => {
    const phone = await newPhone(HELD);
    phone.late = { getState: STEP_LIMIT_MS + 500 };
    await relaunch(phone, 0, '/filter');
    await pass(STEP_LIMIT_MS);
    expect(screen.getByText("flust can't tell whether the filter is on.")).toBeOnTheScreen();
    phone.late = {};
    await press('Try again');
    await pass(STEP_LIMIT_MS);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
  });
});

describe("the system's dialog", () => {
  it('has all the time it needs', async () => {
    const phone = await newPhone();
    await launch(phone, '/filter');
    const answer = hold(phone, 'requestAuthorization');
    await turnOnFromTheSwitch();
    await pass(5 * MS_PER_MINUTE);
    expect(theSwitch()).toBeDisabled();
    expect(screen.getByText(ASKED)).toBeOnTheScreen();
    answer();
    await pass(0);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(screen.queryByText(ASKED)).toBeNull();
  });

  it('changes nothing when it is closed', async () => {
    const phone = await newPhone();
    phone.answers = 'close';
    await launch(phone, '/filter');
    await turnOnFromTheSwitch();
    expect(phone.dialogs).toBe(1);
    expect(phone.policy).toBe('none');
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

// A tap on a reminder opens another screen over the filter's, which stays mounted under it.
describe('a request that fails while another screen covers the filter', () => {
  const OFFLINE = /Check the connection/;
  const alerts = () => screen.queryAllByRole('alert');

  // The filter screen, with a request that Apple has not answered.
  async function asking(prepare: (phone: Phone) => Promise<unknown> = async () => undefined) {
    const phone = await newPhone();
    await prepare(phone);
    await launch(phone, '/settings');
    if (mockApp.security.kind !== 'none') await press('Enter passcode');
    await act(async () => router.push('/filter'));
    await pass(0);
    const announced = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => undefined)
      .mockClear();
    const answer = hold(phone, 'requestAuthorization');
    await turnOnFromTheSwitch();
    const allow = async () => {
      answer();
      await pass(0);
    };
    const fail = async () => {
      phone.broken = { requestAuthorization: 'offline' };
      await allow();
    };
    const said = () => announced.mock.calls.map(([text]) => text).filter((text) => text !== ASKED);
    return { allow, fail, said };
  }

  async function failUnder(route: '/' | '/check-in') {
    const { fail, said } = await asking();
    await act(async () => mockApp.tapReminder(route));
    await pass(0);
    expect(screen).toHavePathname(route);
    await fail();
    await pass(SEEN_MS);
    expect(alerts()).toHaveLength(0);
    expect(said()).toEqual([]);
    return { said };
  }

  const backTo = async (route: string) => {
    await act(async () => router.back());
    await pass(0);
    expect(screen).toHavePathname(route);
  };

  it('says it once, on the filter screen opened next, and not on the one covered', async () => {
    const { said } = await failUnder('/');
    await act(async () => router.push('/filter'));
    await pass(SEEN_MS);
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0]).toHaveTextContent(OFFLINE);
    expect(said()).toEqual([expect.stringMatching(OFFLINE)]);

    await backTo('/');
    await backTo('/filter');
    expect(alerts()).toHaveLength(0);
    expect(said()).toHaveLength(1);
  });

  it('says it once when the covered screen is back in front, until it is covered again', async () => {
    const { said } = await failUnder('/check-in');
    await backTo('/filter');
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0]).toHaveTextContent(OFFLINE);
    await pass(MS_PER_MINUTE);
    expect(said()).toEqual([expect.stringMatching(OFFLINE)]);

    await press('Licenses for the lists');
    await backTo('/filter');
    expect(alerts()).toHaveLength(0);
    expect(said()).toHaveLength(1);
  });

  it('still says it when the covered screen is gone without having shown it', async () => {
    const { said } = await failUnder('/check-in');
    await act(async () => router.dismissTo('/'));
    await pass(0);
    await act(async () => router.push('/filter'));
    await pass(SEEN_MS);
    expect(alerts()).toHaveLength(1);
    expect(said()).toEqual([expect.stringMatching(OFFLINE)]);
  });

  async function saidOnTheWayBack(said: () => string[]) {
    await pass(SEEN_MS);
    expect(screen).toHavePathname('/check-in');
    expect(alerts()).toHaveLength(0);
    expect(said()).toEqual([]);
    await backTo('/filter');
    await pass(SEEN_MS);
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0]).toHaveTextContent(OFFLINE);
    expect(said()).toEqual([expect.stringMatching(OFFLINE)]);
  }

  // The filter screen is still the focused one when the failure comes, with nobody to see it.
  it('still says it when it came in the background, before a reminder is tapped', async () => {
    const { fail, said } = await asking();
    await become('background');
    await fail();
    await pass(MS_PER_MINUTE);
    await comeBack();
    await act(async () => mockApp.tapReminder('/check-in'));
    await saidOnTheWayBack(said);
  });

  it('still says it when it came under the lock, before a reminder is tapped', async () => {
    mockApp.security = { kind: 'passcode' };
    const { fail, said } = await asking((phone) =>
      withStorage(phone, (open) => open.lock.saveSettings({ enabled: true, delay: 0 })),
    );
    // The request no longer counts as a system screen, which would hold the lock back.
    await pass(UNANSWERED_MS);
    await become('background');
    await pass(0);
    await comeBack();
    await pass(0);
    expect(screen.getByText('Enter passcode')).toBeOnTheScreen();
    await fail();
    await pass(MS_PER_MINUTE);
    await act(async () => mockApp.tapReminder('/check-in'));
    expect(screen).toHavePathname('/filter');
    await fireEvent.press(screen.getByText('Enter passcode'));
    await saidOnTheWayBack(said);
  });

  it('reads a success only once the covered screen is back in front', async () => {
    const { said, allow } = await asking();
    await act(async () => mockApp.tapReminder('/check-in'));
    await allow();
    await pass(CERTAIN_MS);
    expect(said()).toEqual([]);
    await backTo('/filter');
    expect(said()).toEqual(['The filter is on.']);
    expect(alerts()).toHaveLength(0);
  });
});

// A tap on a reminder opens another home over the filter's screen, which stays mounted under it.
describe('a request to turn the filter off, with the filter open twice', () => {
  const CANCEL = 'Cancel the request';
  const waits = (minutes: number) =>
    expect(screen.getByLabelText(`You can confirm in ${minutes} min.`)).toBeOnTheScreen();
  const nothingWaits = () => {
    expect(screen.queryByText(CANCEL)).toBeNull();
    expect(screen.queryByText('Confirm')).toBeNull();
  };

  async function askThenOpenAgain(ms: number) {
    const phone = await newPhone(HELD);
    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    await fireEvent.press(theSwitch());
    // `pass` moves the phone's clock before the date, which must not drift apart from it here.
    for (let left = ms; left > 0; left -= MS_PER_MINUTE) await pass(Math.min(left, MS_PER_MINUTE));
    await openAgain();
    return phone;
  }

  async function openAgain() {
    await act(async () => mockApp.tapReminder('/'));
    await pass(0);
    expect(screen).toHavePathname('/');
    await act(async () => router.push('/filter'));
    await pass(0);
  }

  async function backToTheFirst() {
    for (const path of ['/', '/filter']) {
      await act(async () => router.back());
      await pass(0);
      expect(screen).toHavePathname(path);
    }
  }

  it('is cancelled on both', async () => {
    const phone = await askThenOpenAgain(FILTER_WAIT_MS);
    await press(CANCEL);
    nothingWaits();
    await backToTheFirst();
    nothingWaits();
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(phone.policy).toBe('current');
    expect(phone.calls).not.toContain('turnOff');
  });

  // The first screen goes on showing the filter off, as it was when it was covered.
  it.each(['second', 'first'])(
    'waits when the filter was turned on over a screen that shows it off, then goes off from the %s',
    async (confirmedOn) => {
      const phone = await newPhone();
      await launch(phone, '/filter');
      expect(theSwitch()).not.toBeChecked();
      await openAgain();
      await turnOnFromTheSwitch();
      expect(phone.policy).toBe('current');
      await fireEvent.press(theSwitch());
      await pass(0);
      waits(20);
      await pass(5 * MS_PER_MINUTE);
      waits(15);
      if (confirmedOn === 'first') await backToTheFirst();
      waits(15);
      await pass(15 * MS_PER_MINUTE);
      await press('Confirm');
      await press('Turn off');
      expect(phone.policy).toBe('none');
      nothingWaits();
      if (confirmedOn === 'second') await backToTheFirst();
      nothingWaits();
      expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    },
  );

  it('waits 20 minutes again on both when it is asked again after a cancel', async () => {
    const phone = await askThenOpenAgain(18 * MS_PER_MINUTE);
    waits(2);
    await press(CANCEL);
    await fireEvent.press(theSwitch());
    await pass(0);
    waits(20);
    await pass(5 * MS_PER_MINUTE);
    await backToTheFirst();
    waits(15);
    await pass(15 * MS_PER_MINUTE);
    await press('Confirm');
    await press('Turn off');
    expect(phone.policy).toBe('none');
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
  });

  // The time is saved every ten seconds, which the covered screen must not do with its own.
  it.each([0, 6, 7, 8, 10, 11, 60])(
    'stays cancelled when flust is closed %i seconds later',
    async (seconds) => {
      const phone = await askThenOpenAgain(18 * MS_PER_MINUTE + 3 * MS_PER_SECOND);
      await press(CANCEL);
      await pass(seconds * MS_PER_SECOND);
      await relaunch(phone, 0, '/filter');
      await pass(CERTAIN_MS);
      nothingWaits();
      expect(theSwitch()).toBeChecked();
    },
  );

  it.each([0, 6, 7, 8, 10, 11, 60])(
    'keeps the new wait when flust is closed %i seconds after it was asked again',
    async (seconds) => {
      const phone = await askThenOpenAgain(18 * MS_PER_MINUTE + 3 * MS_PER_SECOND);
      await press(CANCEL);
      await fireEvent.press(theSwitch());
      await pass(seconds * MS_PER_SECOND);
      await relaunch(phone, 0, '/filter');
      await pass(FILTER_WAIT_MS - (seconds + 1) * MS_PER_SECOND);
      expect(screen.queryByText('Confirm')).toBeNull();
      await pass(MS_PER_SECOND);
      await press('Confirm');
      await press('Turn off');
      expect(phone.policy).toBe('none');
    },
  );
});

// Not documented: when flust sees it, and what it can still read of the store.
describe('the access removed in the Settings', () => {
  it.each([
    ['still read', true],
    ['no longer read', false],
  ])('shows, with the store %s, and the filter is back with the access', async (_, reads) => {
    const phone = await newPhone(HELD);
    Object.assign(phone.withoutAccess, { reads, clears: true });
    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    phone.removeAccess({ seen: 'at-once' });
    await comeBack();
    await pass(CERTAIN_MS);
    expect(screen.getByText("The filter isn't working right now.")).toBeOnTheScreen();
    expect(screen.getByText('flust no longer has access to Screen Time.')).toBeOnTheScreen();

    await relaunch(phone, 0, '/');
    await pass(CERTAIN_MS);
    expect(chip()).toHaveTextContent('Filter inactive');

    phone.giveAccess({ seen: 'at-once' });
    await comeBack();
    await pass(CERTAIN_MS);
    expect(chip()).toBeNull();
    expect(screen.getByText('Filter active')).toBeOnTheScreen();
    // Still wanted all along: turning it off takes the wait.
    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    await expectTheWait(phone);
  });

  // It used to be taken back as wanted at each reading, then at each launch.
  it('lets the filter be turned off for good, even when the store keeps it', async () => {
    const phone = await newPhone(HELD);
    phone.withoutAccess.clears = false;
    phone.removeAccess({ seen: 'next-launch' });
    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    await waitThenTurnOff();
    expect(phone.policy).toBe('current');
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    expect(screen.getByText(MAY_RETURN)).toBeOnTheScreen();

    await relaunch(phone, DOUBT_STEP_MS, '/filter');
    await pass(2 * CERTAIN_MS);
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    expect(screen.getByText(MAY_RETURN)).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^You can confirm in/)).toBeNull();

    // The status never settles: flust says that it cannot confirm it, and takes nothing back.
    for (let time = 0; time < 2; time += 1) {
      await relaunch(phone, 'never', '/filter');
      await pass(2 * CERTAIN_MS);
      expect(screen.getByText(CANNOT_CONFIRM_OFF)).toBeOnTheScreen();
      expect(theSwitch()).not.toBeChecked();
      expect(await savedChoice(phone)).toBe('off');
    }
    await relaunch(phone, 'never', '/');
    await pass(2 * CERTAIN_MS);
    expect(chip()).toBeNull();
  });

  it('brings back a filter turned off without it once the access is given again', async () => {
    const phone = await newPhone(HELD);
    phone.withoutAccess.clears = false;
    phone.removeAccess({ seen: 'next-launch' });
    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    await waitThenTurnOff();

    phone.giveAccess({ seen: 'at-once' });
    await comeBack();
    await pass(CERTAIN_MS);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    await expectTheWait(phone);
  });

  it('is not seen while it still reads as approved and the store takes the filter', async () => {
    const phone = await newPhone();
    phone.withoutAccess.writes = true;
    await launch(phone, '/filter');
    const turnOn = hold(phone, 'turnOn');
    await turnOnFromTheSwitch();
    phone.removeAccess({ seen: 'next-launch' });
    turnOn();
    await pass(0);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();

    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    expect(screen.getByText("The filter isn't working right now.")).toBeOnTheScreen();
  });

  it('shows at the next launch when the status does not follow until then', async () => {
    const phone = await newPhone(HELD);
    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    phone.removeAccess({ seen: 'next-launch' });
    await comeBack();
    await pass(CERTAIN_MS);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();

    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    expect(screen.getByText("The filter isn't working right now.")).toBeOnTheScreen();
  });
});

// A status that never settles without a request, with a store that then neither reads nor clears.
describe('a turning off that flust cannot confirm', () => {
  async function turnOffInDoubt() {
    const phone = await newPhone(HELD);
    Object.assign(phone.withoutAccess, { reads: false, clears: false });
    await relaunch(phone, 'never', '/filter');
    await pass(CERTAIN_MS);
    await waitThenTurnOff();
    expect(phone.policy).toBe('current');
    expect(screen.getByText(CANNOT_CONFIRM_OFF)).toBeOnTheScreen();
    return phone;
  }

  it('is finished after a tap, with no dialog for a person who gave the access', async () => {
    const phone = await turnOffInDoubt();
    await press('Check access');
    expect(phone.dialogs).toBe(0);
    expect(phone.calls).not.toContain('turnOn');
    expect(phone.policy).toBe('none');
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
  });

  // flust reads an empty store then, and says nothing at each launch to those who turned it off.
  it('shows as off at the next launch, then as on if the access is confirmed', async () => {
    const phone = await turnOffInDoubt();
    await relaunch(phone, 'never', '/filter');
    await pass(CERTAIN_MS);
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();

    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    await expectTheWait(phone);
  });
});

describe('erasing everything', () => {
  async function erase() {
    await press('Erase your data');
    await press('Erase everything');
    await pass(STEP_LIMIT_MS);
  }

  it('leaves nothing of a request for the access still without an answer', async () => {
    const phone = await newPhone();
    await launch(phone, '/filter');
    const answer = hold(phone, 'requestAuthorization');
    await turnOnFromTheSwitch();
    await pass(ASKING_SHOWN_MS);
    expect(screen.getByText(ASKED)).toBeOnTheScreen();

    await act(async () => router.back());
    await pass(0);
    expect(screen.queryByText(ASKED)).toBeNull();
    await act(async () => router.push('/erase'));
    await pass(0);
    await erase();
    // Clearing the store does not wait for the answer, so nothing says that the filter may be on.
    expect(phone.calls).toContain('turnOff');
    expect(screen.queryByText(FILTER_LEFT)).toBeNull();
    expect(screen.queryByText(ASKED)).toBeNull();
    expect(screen.getByText('Start')).toBeOnTheScreen();
    answer();
    await pass(ASKING_SHOWN_MS);
    expect(phone.policy).toBe('none');
    expect(screen.queryByText(ASKED)).toBeNull();
  });

  it('leaves nothing of a failure that no screen has shown yet', async () => {
    const phone = await newPhone();
    await launch(phone, '/settings');
    await act(async () => router.push('/filter'));
    await pass(0);
    const answer = hold(phone, 'requestAuthorization');
    await turnOnFromTheSwitch();
    await act(async () => router.back());
    await pass(0);
    phone.broken = { requestAuthorization: 'offline' };
    answer();
    await pass(0);
    expect(screen.queryByRole('alert')).toBeNull();

    await act(async () => router.push('/erase'));
    await pass(0);
    await erase();
    await press('Start');
    for (let step = 0; step < 3; step += 1) await press('Continue');
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // The onboarding is not what these journeys are about: a new journey is there at the next launch.
  async function startANewJourney(phone: Phone, settlesAfter: number | 'never') {
    await seedJourney(phone.storage, journeyOf(NOW));
    await relaunch(phone, settlesAfter, '/filter');
    await pass(CERTAIN_MS);
  }

  it('turns the filter off with no wait, and the new journey finds none', async () => {
    const phone = await newPhone(HELD);
    await relaunch(phone, 0, '/erase');
    await erase();
    expect(phone.policy).toBe('none');
    expect(screen.getByText('Start')).toBeOnTheScreen();
    await startANewJourney(phone, 0);
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
  });

  // Not documented: whether flust can clear the store before its access reads as given.
  it('says that the filter may still be on, and the new journey takes the wait', async () => {
    const phone = await newPhone(HELD);
    Object.assign(phone.withoutAccess, { reads: true, clears: false });
    await relaunch(phone, 'never', '/erase');
    await erase();
    expect(screen.getByText(FILTER_LEFT)).toBeOnTheScreen();
    await press('Try again');
    expect(screen.getByText("flust still couldn't remove everything.")).toBeOnTheScreen();
    await press('Continue');
    expect(screen.getByText('Start')).toBeOnTheScreen();

    await startANewJourney(phone, 'never');
    expect(screen.getByText(CANNOT_CONFIRM)).toBeOnTheScreen();
    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    await expectTheWait(phone);
  });

  // A limit: Apple's store says that it is empty, and flust cannot tell that it is not.
  it('does not see a filter that the store neither shows nor clears, which then takes the wait', async () => {
    const phone = await newPhone(HELD);
    Object.assign(phone.withoutAccess, { reads: false, clears: false });
    await relaunch(phone, 'never', '/erase');
    await erase();
    expect(phone.policy).toBe('current');
    expect(screen.queryByText(FILTER_LEFT)).toBeNull();
    expect(screen.getByText('Start')).toBeOnTheScreen();

    await startANewJourney(phone, 0);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    await expectTheWait(phone);
  });

  it('starts with the filter off when the access is gone, and finds it again if the access comes back', async () => {
    const phone = await newPhone({ authorization: 'denied', policy: 'current' });
    Object.assign(phone.withoutAccess, { reads: true, clears: false });
    await relaunch(phone, 0, '/erase');
    await pass(CERTAIN_MS);
    await erase();
    expect(screen.getByText(FILTER_LEFT)).toBeOnTheScreen();
    await press('Continue');
    await startANewJourney(phone, 0);
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();

    phone.giveAccess({ seen: 'at-once' });
    await comeBack();
    await pass(CERTAIN_MS);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    await expectTheWait(phone);
  });
});

// Apple never answered the request of the journey erased, and the new one asks again.
describe('the onboarding while a request waits for its answer', () => {
  const button = (name: string) => screen.getByRole('button', { name });

  const STEPS = new Set(['Your first plan', "Apple's adult filter", 'When do you start?']);

  async function onTheFilterStep() {
    const phone = await newPhone();
    await launch(phone, '/filter');
    const answer = hold(phone, 'requestAuthorization');
    await turnOnFromTheSwitch();
    await act(async () => router.push('/erase'));
    await pass(0);
    await press('Erase your data');
    await press('Erase everything');
    await pass(STEP_LIMIT_MS);
    await press('Start');
    for (let step = 0; step < 3; step += 1) await press('Continue');
    await press('Turn on');
    await pass(ASKING_SHOWN_MS);
    expect(screen.getByText(ASKED)).toBeOnTheScreen();
    expect(button('Turn on')).toBeDisabled();
    const announced = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => undefined)
      .mockClear();
    // Without the title of each step, which is read as it comes.
    const said = () =>
      announced.mock.calls.map(([text]) => text).filter((text) => !STEPS.has(text));
    return { phone, answer, said };
  }

  it('goes back and says again that it waits', async () => {
    const { phone, answer, said } = await onTheFilterStep();
    await fireEvent.press(button('Back'));
    await pass(0);
    expect(screen.queryByText(ASKED)).toBeNull();
    expect(screen.queryByText('Turn on')).toBeNull();
    await press('Continue');
    expect(screen.getByText(ASKED)).toBeOnTheScreen();
    expect(button('Turn on')).toBeDisabled();
    expect(said()).toEqual([]);

    answer();
    await pass(0);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(said()).toEqual(['The filter is on.']);
    expect(phone.dialogs).toBe(1);
  });

  // Apple shows no dialog to a person who gave the access before the erase.
  it.each([
    ['yes with no dialog', 'on the next step', { access: 'given' }, 0],
    ['yes', 'on the next step', { answers: 'allow' }, 1],
    ['no', 'on the next step', { answers: 'close' }, 1],
    ['yes with no dialog', 'at home', { access: 'given' }, 0],
    ['yes', 'at home', { answers: 'allow' }, 1],
    ['no', 'at home', { answers: 'close' }, 1],
  ] as const)(
    'leaves the filter off after "Not now" and a late %s %s, and moves and says nothing',
    async (_, where, set, dialogs) => {
      const { phone, answer, said } = await onTheFilterStep();
      Object.assign(phone, set);
      await press('Not now');
      if (where === 'at home') await press('Start');
      const shown = where === 'at home' ? '/' : '/onboarding';
      expect(screen).toHavePathname(shown);

      answer();
      await pass(CERTAIN_MS);
      expect(screen).toHavePathname(shown);
      if (where !== 'at home') await press('Start');
      expect(screen).toHavePathname('/');
      expect(chip()).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(said()).toEqual([]);

      expect(phone.policy).toBe('none');
      expect(phone.dialogs).toBe(dialogs);
      await act(async () => router.push('/filter'));
      await pass(CERTAIN_MS);
      expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
      expect(await savedChoice(phone)).toBeNull();
    },
  );

  it.each(['the step', 'the filter screen'] as const)(
    'turns on after "Not now" when the person asks again from %s before the answer',
    async (where) => {
      const { phone, answer } = await onTheFilterStep();
      await press('Not now');
      if (where === 'the step') {
        await fireEvent.press(button('Back'));
        await pass(0);
      } else {
        await press('Start');
        await act(async () => router.push('/filter'));
        await pass(0);
        expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
        expect(theSwitch()).toBeEnabled();
      }
      expect(screen.queryByText(ASKED)).toBeNull();
      if (where === 'the step') await press('Turn on');
      else await turnOnFromTheSwitch();
      await pass(ASKING_SHOWN_MS);
      expect(screen.getByText(ASKED)).toBeOnTheScreen();
      expect(phone.policy).toBe('none');

      answer();
      await pass(0);
      expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
      expect(phone.dialogs).toBe(1);
      expect(phone.calls.filter((call) => call === 'turnOn')).toHaveLength(1);
      expect(await savedChoice(phone)).toBe('on');
    },
  );

  it('is over with flust: the next launch goes on where the person was, with the filter off', async () => {
    const { phone } = await onTheFilterStep();
    await press('Not now');
    await relaunch(phone, 0, '/');
    expect(screen.getByText('Start')).toBeOnTheScreen();
    await press('Start');
    await act(async () => router.push('/filter'));
    await pass(CERTAIN_MS);
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    expect(screen.queryByText(ASKED)).toBeNull();
  });
});

describe('restoring a backup', () => {
  async function restore() {
    await press('Choose the file');
    await fireEvent.changeText(screen.getByLabelText('Passphrase'), 'correct horse battery');
    await press('Restore');
    await press('Replace');
    await pass(CERTAIN_MS);
  }

  it.each([0, 'never'] as const)(
    'keeps the filter, which still takes the wait (status settled after %s)',
    async (settlesAfter) => {
      const phone = await newPhone(HELD);
      mockApp.backup = await backupOf(phone);
      await relaunch(phone, settlesAfter, '/restore');
      await restore();
      expect(phone.policy).toBe('current');
      expect(await savedChoice(phone)).toBe('on');

      await relaunch(phone, 0, '/filter');
      await pass(CERTAIN_MS);
      await expectTheWait(phone);
    },
  );

  it('is no way around the wait with the access removed, then given back', async () => {
    const phone = await newPhone({ authorization: 'denied', policy: 'current' });
    mockApp.backup = await backupOf(phone);
    await relaunch(phone, 0, '/restore');
    await restore();
    expect(await savedChoice(phone)).toBeNull();

    phone.giveAccess({ seen: 'next-launch' });
    await relaunch(phone, 0, '/filter');
    await pass(CERTAIN_MS);
    expect(await savedChoice(phone)).toBe('on');
    await expectTheWait(phone);
  });
});

// docs/decisions/0071-block-apps-on-iphone.md. The values are Apple's, of which flust knows nothing.
describe('the blocked apps', () => {
  const ON = 'Blocking is on.';
  const NONE = 'Nothing is blocked.';
  const INACTIVE = "Blocking isn't working right now.";
  const PART = 'Part of the blocking may not work any more.';
  const CHANGED = /^flust no longer finds in Screen Time what you wanted to unblock/;
  const apps = (...names: string[]): BlockedItems => ({ ...NOTHING, apps: names });
  const CHOICE: BlockedItems = { apps: ['insta', 'tok'], categories: ['social'], sites: ['web'] };

  async function phoneThatBlocks(blocks: BlockedItems, state: Partial<ScreenTimeState> = {}) {
    const phone = await newPhone({ authorization: 'approved', ...state });
    phone.blocks = blocks;
    await withStorage(phone, async (open) => unwrap(await open.blocks.saveWanted(true)));
    return phone;
  }

  async function openBlocks(phone: Phone, settlesAfter: number | 'never' = 0) {
    await relaunch(phone, settlesAfter, '/blocked-apps');
    await pass(CERTAIN_MS);
  }

  async function choose(phone: Phone, chosen: BlockedItems | null, row = 'Change what is blocked') {
    phone.picks = () => chosen;
    await press(row);
    await pass(0);
  }

  async function confirmUnblocking() {
    await press('Confirm');
    await press('Unblock');
    await pass(0);
  }

  // `pass` moves the phone's clock before the date: a restart needs a save made after both.
  async function waitThenSave() {
    await pass(FILTER_WAIT_MS);
    await pass(MS_PER_MINUTE);
  }

  const waits = (minutes: number) =>
    expect(screen.getByLabelText(`You can confirm in ${minutes} min.`)).toBeOnTheScreen();
  const nothingWaits = () => expect(screen.queryByLabelText(/^You can confirm in/)).toBeNull();
  // As another launch would find it now.
  const savedRequest = async (phone: Phone) =>
    unwrap(
      await withStorage(phone, (open) =>
        open.blocks.loadRequest(() => ({ wall: Date.now(), elapsed: mockApp.elapsed, boot: null })),
      ),
    );

  it('blocks at once what is chosen, and says how many of each', async () => {
    const phone = await newPhone();
    await launch(phone, '/settings');
    expect(screen.getByRole('button', { name: /^Blocked apps/ })).toHaveTextContent(
      'Blocked appsNone',
    );
    await act(async () => router.push('/blocked-apps'));
    await pass(0);
    expect(screen.getByText(NONE)).toBeOnTheScreen();
    expect(screen.getByText(/^What you remove stays blocked for 20 minutes/)).toBeOnTheScreen();
    const details = [/^If you block the Instagram app/, /^Everything can also be unblocked/];
    for (const text of details) expect(screen.queryByText(text)).toBeNull();
    await press('Learn more');
    for (const text of details) expect(screen.getByText(text)).toBeOnTheScreen();
    await choose(phone, CHOICE, 'Choose what to block');

    expect(phone.dialogs).toBe(1);
    expect(phone.pickers).toEqual([NOTHING]);
    expect(phone.blocks).toEqual(CHOICE);
    expect(screen.getByText(ON)).toBeOnTheScreen();
    expect(screen.getByText('2 apps, 1 category, 1 site')).toBeOnTheScreen();
    expect(screen.getByText(/not which ones/)).toBeOnTheScreen();
    nothingWaits();
    // The filter is another matter.
    expect(phone.policy).toBe('none');

    await relaunch(phone, 0, '/settings');
    await pass(CERTAIN_MS);
    expect(screen.getByRole('button', { name: /^Blocked apps/ })).toHaveTextContent(
      'Blocked apps4 chosen',
    );
  });

  it('changes nothing when the picker is cancelled', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    await openBlocks(phone);
    await choose(phone, null);
    expect(phone.pickers).toEqual([CHOICE]);
    expect(phone.blocks).toEqual(CHOICE);
    nothingWaits();
  });

  describe('a choice that adds and takes out', () => {
    it('blocks the new ones at once, and the others stay blocked until the wait is confirmed', async () => {
      const phone = await phoneThatBlocks(apps('a', 'b'));
      await openBlocks(phone);
      await choose(phone, apps('b', 'c'));
      expect(phone.blocks).toEqual(apps('a', 'b', 'c'));
      expect(screen.getByText('Blocking stays on')).toBeOnTheScreen();
      expect(screen.getByText('Waiting to unblock 1 app.')).toBeOnTheScreen();
      waits(20);
      expect(screen.queryByText('Confirm')).toBeNull();
      await pass(FILTER_WAIT_MS);
      expect(phone.blocks).toEqual(apps('a', 'b', 'c'));
      await press('Confirm');
      expect(screen.getByText('Unblock 1 app?')).toBeOnTheScreen();
      await press('Unblock');
      expect(phone.blocks).toEqual(apps('b', 'c'));
      expect(screen.getByText(ON)).toBeOnTheScreen();
      nothingWaits();
      expect(await savedRequest(phone)).toBeNull();
    });

    it('starts the wait again for one more, and keeps the time for one less', async () => {
      const phone = await phoneThatBlocks(apps('a', 'b', 'c'));
      await openBlocks(phone);
      await choose(phone, apps('b', 'c'));
      await pass(15 * MS_PER_MINUTE);
      waits(5);
      await choose(phone, apps('c'));
      // Opened on what is still wanted.
      expect(phone.pickers.at(-1)).toEqual(apps('b', 'c'));
      waits(20);
      await pass(5 * MS_PER_MINUTE);
      await choose(phone, apps('b', 'c'));
      waits(15);
      expect(phone.blocks).toEqual(apps('a', 'b', 'c'));
      await pass(15 * MS_PER_MINUTE);
      await confirmUnblocking();
      expect(phone.blocks).toEqual(apps('b', 'c'));
    });

    it('drops the request once everything is chosen again', async () => {
      const phone = await phoneThatBlocks(apps('a', 'b'));
      await openBlocks(phone);
      await choose(phone, apps('a'));
      waits(20);
      await choose(phone, apps('a', 'b'));
      nothingWaits();
      expect(screen.getByText(ON)).toBeOnTheScreen();
    });
  });

  it('keeps everything when the request is cancelled or not confirmed in time', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    await openBlocks(phone);
    await press('Unblock everything');
    expect(screen.getByText('You asked to unblock everything.')).toBeOnTheScreen();
    await press('Cancel the request');
    nothingWaits();

    await press('Unblock everything');
    await pass(FILTER_WAIT_MS);
    expect(screen.getByText('Confirm')).toBeOnTheScreen();
    await pass(FULL_REQUEST_MS - FILTER_WAIT_MS);
    expect(screen.queryByText('Confirm')).toBeNull();
    expect(phone.blocks).toEqual(CHOICE);
    expect(phone.calls).not.toContain('clearBlocks');
  });

  it('goes on waiting through a restart', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    await openBlocks(phone);
    await press('Unblock everything');
    await pass(10 * MS_PER_MINUTE);
    await openBlocks(phone);
    await pass(10 * MS_PER_MINUTE);
    await confirmUnblocking();
    expect(phone.blocks).toEqual(NOTHING);
    expect(screen.getByText(NONE)).toBeOnTheScreen();
    await openBlocks(phone);
    expect(screen.getByText(NONE)).toBeOnTheScreen();
  });

  describe('and the filter', () => {
    it('each wait and stop on their own', async () => {
      const phone = await phoneThatBlocks(CHOICE, HELD);
      await openBlocks(phone);
      await press('Unblock everything');
      await pass(10 * MS_PER_MINUTE);
      await act(async () => router.push('/filter'));
      await pass(0);
      await fireEvent.press(theSwitch());
      await pass(0);
      waits(20);
      await pass(10 * MS_PER_MINUTE);
      waits(10);
      await act(async () => router.back());
      // The sheets of a screen come back a moment after it (CoveredSheets).
      await pass(MS_PER_SECOND);
      await confirmUnblocking();
      expect(phone.blocks).toEqual(NOTHING);
      expect(phone.policy).toBe('current');
      expect(phone.calls).not.toContain('turnOff');
    });

    it('turned off, leaves the apps blocked', async () => {
      const phone = await phoneThatBlocks(CHOICE, HELD);
      await relaunch(phone, 0, '/filter');
      await pass(CERTAIN_MS);
      await expectTheWait(phone);
      expect(phone.blocks).toEqual(CHOICE);
      expect(phone.calls).not.toContain('clearBlocks');
      await openBlocks(phone);
      expect(screen.getByText(ON)).toBeOnTheScreen();
    });
  });

  // Apple voids what was chosen once the access is removed, whatever the store still holds.
  it('are to be chosen again after the access was removed, then given back', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    await openBlocks(phone);
    phone.removeAccess({ seen: 'at-once' });
    await comeBack();
    await pass(CERTAIN_MS);
    expect(screen.getByText(INACTIVE)).toBeOnTheScreen();
    expect(screen.getByText('flust no longer has access to Screen Time.')).toBeOnTheScreen();

    phone.giveAccess({ seen: 'next-launch' });
    await openBlocks(phone);
    expect(screen.queryByText(ON)).toBeNull();
    expect(screen.getByText('Blocking may not work any more.')).toBeOnTheScreen();
    await choose(phone, apps('new'), 'Choose again');
    expect(phone.pickers).toEqual([NOTHING]);
    expect(phone.blocks.apps).toContain('new');
    // What was held before may block after all: it goes with the wait, as anything else.
    waits(20);
    // Only the new one is sure to block, also after a restart.
    expect(screen.queryByText(ON)).toBeNull();
    await openBlocks(phone);
    expect(screen.getByText(PART)).toBeOnTheScreen();
    expect(screen.queryByText('Choose again')).toBeNull();
    await pass(FILTER_WAIT_MS);
    await confirmUnblocking();
    expect(phone.blocks).toEqual(apps('new'));
    expect(screen.getByText(ON)).toBeOnTheScreen();
    await openBlocks(phone);
    expect(screen.getByText(ON)).toBeOnTheScreen();
  });

  it('are to be chosen again when the access is given back from here', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    await openBlocks(phone);
    // Seen by the first reading that follows the tap, and by no other.
    phone.removeAccess({ seen: 'at-once' });
    await choose(phone, apps('new'));
    expect(phone.dialogs).toBe(1);
    expect(phone.pickers).toEqual([NOTHING]);
    expect(screen.getByText(PART)).toBeOnTheScreen();
  });

  describe('that are chosen again just as they were, after the access was removed', () => {
    async function chosenAgain(broken: Phone['broken']) {
      const phone = await phoneThatBlocks(CHOICE);
      await openBlocks(phone);
      phone.removeAccess({ seen: 'at-once' });
      await comeBack();
      await pass(CERTAIN_MS);
      phone.giveAccess({ seen: 'next-launch' });
      await openBlocks(phone);
      phone.broken = broken;
      await choose(phone, CHOICE, 'Choose again');
      return phone;
    }

    it('are written again, and then block', async () => {
      const phone = await chosenAgain({});
      expect(phone.calls).toContain('addBlocks');
      expect(screen.getByText(ON)).toBeOnTheScreen();
      nothingWaits();
    });

    // The store reads as it did before, which proves nothing.
    it('are not said to block when they could not be written', async () => {
      await chosenAgain({ addBlocks: 'not-applied' });
      expect(screen.queryByText(ON)).toBeNull();
      expect(screen.getByRole('alert')).toHaveTextContent(/^flust couldn't apply what you chose/);
    });
  });

  describe('that Screen Time no longer holds as they were chosen', () => {
    async function changedMeanwhile(leaveFirst: boolean) {
      const phone = await phoneThatBlocks(apps('a', 'b'));
      await openBlocks(phone);
      await choose(phone, apps('b'));
      if (leaveFirst) await pass(FILTER_WAIT_MS);
      phone.blocks = apps('a, changed', 'b');
      return phone;
    }

    async function expectTheWayOut(phone: Phone) {
      expect(screen.getByRole('alert')).toHaveTextContent(CHANGED);
      nothingWaits();
      expect(await savedRequest(phone)).toBeNull();
      expect(phone.blocks).toEqual(apps('a, changed', 'b'));
      await press('Unblock everything');
      // Whatever Apple changes again.
      phone.blocks = apps('a, again', 'b, again');
      await openBlocks(phone);
      await pass(FILTER_WAIT_MS);
      await confirmUnblocking();
      expect(phone.blocks).toEqual(NOTHING);
      expect(screen.getByText(NONE)).toBeOnTheScreen();
    }

    it('stay blocked when the request is confirmed, which says so', async () => {
      const phone = await changedMeanwhile(true);
      await confirmUnblocking();
      await expectTheWayOut(phone);
    });

    it('end the request with a word as soon as flust reads them', async () => {
      const phone = await changedMeanwhile(false);
      await openBlocks(phone);
      await pass(SEEN_MS);
      await expectTheWayOut(phone);
    });
  });

  it('stay with their request while flust cannot read them', async () => {
    const phone = await phoneThatBlocks(apps('a', 'b'));
    await openBlocks(phone);
    await choose(phone, apps('b'));
    await waitThenSave();
    phone.withoutAccess.reads = false;
    await relaunch(phone, 'never', '/blocked-apps');
    await pass(CERTAIN_MS);
    // Nothing of what it is about shows, which is not everything.
    expect(screen.getByText('Waiting to unblock 1 app.')).toBeOnTheScreen();
    await confirmUnblocking();
    expect(screen.getByRole('alert')).toHaveTextContent(
      "flust can't confirm that it is unblocked.",
    );
    expect(screen.getByText('Confirm')).toBeOnTheScreen();
    expect(phone.blocks).toEqual(apps('a', 'b'));
  });

  it('are named as they were asked while the state is not known yet', async () => {
    const phone = await phoneThatBlocks(apps('a', 'b'));
    await openBlocks(phone);
    await choose(phone, apps('b'));
    phone.broken = { getBlocks: 'never' };
    await relaunch(phone, 0, '/blocked-apps');
    expect(screen.getByText('Waiting to unblock 1 app.')).toBeOnTheScreen();
    expect(screen.queryByText('You asked to unblock everything.')).toBeNull();
  });

  it('ask for nothing when the picker ends as it was opened', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    await openBlocks(phone);
    phone.picks = (shown) => ({ ...shown, apps: [...shown.apps].reverse() });
    await press('Change what is blocked');
    nothingWaits();
    await press('Unblock everything');
    await pass(MS_PER_MINUTE);
    await press('Change what is blocked');
    expect(phone.pickers.at(-1)).toEqual(NOTHING);
    waits(19);
    expect(phone.calls).not.toContain('addBlocks');
  });

  describe('added while everything waits to be unblocked', () => {
    it('take 20 minutes of their own before they can go', async () => {
      const phone = await phoneThatBlocks(apps('a'));
      await openBlocks(phone);
      await press('Unblock everything');
      await pass(FILTER_WAIT_MS);
      await choose(phone, apps('new'));
      waits(20);
      expect(screen.getByText('Waiting to unblock 1 app.')).toBeOnTheScreen();
      await pass(FILTER_WAIT_MS);
      await confirmUnblocking();
      expect(phone.blocks).toEqual(apps('new'));
    });

    it('take them too when flust is closed as they are added', async () => {
      const phone = await phoneThatBlocks(apps('a'));
      await openBlocks(phone);
      await press('Unblock everything');
      await pass(FILTER_WAIT_MS);
      hold(phone, 'addBlocks');
      await choose(phone, apps('new'));
      phone.held = {};
      phone.blocks = apps('a', 'new');
      await openBlocks(phone);
      expect(screen.getByText('You asked to unblock everything.')).toBeOnTheScreen();
      waits(20);
    });
  });

  // A tap on a reminder opens another home over the screen, which stays mounted under it.
  describe('on two screens at once', () => {
    async function openAgain() {
      await act(async () => mockApp.tapReminder('/'));
      await pass(0);
      expect(screen).toHavePathname('/');
      await act(async () => router.push('/blocked-apps'));
      await pass(0);
    }

    // To the first of the two, through the home that the reminder opened.
    async function backToTheFirst() {
      for (const path of ['/', '/blocked-apps']) {
        await act(async () => router.back());
        await pass(0);
        expect(screen).toHavePathname(path);
      }
    }

    async function addOnTheSecond() {
      const phone = await phoneThatBlocks(apps('a'));
      await openBlocks(phone);
      await press('Unblock everything');
      await pass(18 * MS_PER_MINUTE);
      await openAgain();
      waits(2);
      await choose(phone, apps('a', 'new'));
      return phone;
    }

    it('have one wait, which an addition starts again on both', async () => {
      const phone = await phoneThatBlocks(apps('a'));
      await openBlocks(phone);
      await press('Unblock everything');
      await pass(18 * MS_PER_MINUTE);
      await openAgain();
      await choose(phone, apps('new'));
      waits(20);
      await pass(2 * MS_PER_MINUTE);
      await backToTheFirst();
      waits(18);
      expect(screen.queryByText('Confirm')).toBeNull();
      expect(screen.getByText('Waiting to unblock 1 app.')).toBeOnTheScreen();
      await pass(18 * MS_PER_MINUTE);
      await confirmUnblocking();
      expect(phone.blocks).toEqual(apps('new'));
    });

    // The first screen goes on showing that nothing is blocked, as when it was covered.
    it.each(['second', 'first'])(
      'wait when they were chosen over a screen that shows none, then go from the %s',
      async (confirmedOn) => {
        const phone = await newPhone({ authorization: 'approved' });
        await openBlocks(phone);
        expect(screen.getByText(NONE)).toBeOnTheScreen();
        await openAgain();
        await choose(phone, apps('a'), 'Choose what to block');
        expect(phone.blocks).toEqual(apps('a'));
        await press('Unblock everything');
        waits(20);
        await pass(5 * MS_PER_MINUTE);
        waits(15);
        if (confirmedOn === 'first') await backToTheFirst();
        waits(15);
        await pass(15 * MS_PER_MINUTE);
        await confirmUnblocking();
        expect(phone.blocks).toEqual(NOTHING);
        nothingWaits();
        if (confirmedOn === 'second') await backToTheFirst();
        nothingWaits();
        expect(screen.getByText(NONE)).toBeOnTheScreen();
      },
    );

    it('drop the request of both when it is chosen again on one', async () => {
      const phone = await addOnTheSecond();
      nothingWaits();
      await pass(2 * MS_PER_MINUTE);
      await backToTheFirst();
      nothingWaits();
      expect(screen.queryByText('Confirm')).toBeNull();
      expect(phone.blocks).toEqual(apps('a', 'new'));
      expect(await savedRequest(phone)).toBeNull();
    });

    // The time is saved every ten seconds, which the covered screen must not do with its own.
    it.each([0, 1, 6, 7, 8, 9, 10, 11, 17, 18, 60, 117, 121])(
      'keep the new wait when flust is closed %i seconds after the addition',
      async (seconds) => {
        const phone = await phoneThatBlocks(apps('a'));
        await openBlocks(phone);
        await press('Unblock everything');
        await pass(18 * MS_PER_MINUTE + 3 * MS_PER_SECOND);
        await openAgain();
        await choose(phone, apps('new'));
        await pass(seconds * MS_PER_SECOND);
        expect((await savedRequest(phone))?.leftMs).toBe(FULL_REQUEST_MS - seconds * MS_PER_SECOND);
        await openBlocks(phone);
        await pass(FILTER_WAIT_MS - seconds * MS_PER_SECOND - CERTAIN_MS - MS_PER_SECOND);
        expect(screen.queryByText('Confirm')).toBeNull();
        await pass(MS_PER_SECOND);
        await confirmUnblocking();
        expect(phone.blocks).toEqual(apps('new'));
      },
    );

    it('close the sheet of the first when the request changes on the second', async () => {
      const phone = await phoneThatBlocks(apps('a'));
      await openBlocks(phone);
      await press('Unblock everything');
      await pass(FILTER_WAIT_MS);
      await press('Confirm');
      expect(screen.getByText('Unblock everything?')).toBeOnTheScreen();
      await openAgain();
      await choose(phone, apps('new'));
      await backToTheFirst();
      expect(screen.queryByText('Unblock')).toBeNull();
      waits(20);
      await pass(FILTER_WAIT_MS);
      expect(screen.queryByText('Unblock')).toBeNull();
      expect(phone.blocks).toEqual(apps('a', 'new'));
    });

    it('unblock once, and say nothing wrong on the other', async () => {
      const phone = await phoneThatBlocks(apps('a', 'b'));
      await openBlocks(phone);
      await choose(phone, apps('b'));
      await pass(FILTER_WAIT_MS);
      await openAgain();
      await confirmUnblocking();
      expect(phone.blocks).toEqual(apps('b'));
      await pass(SEEN_MS);
      expect(screen.queryByRole('alert')).toBeNull();
      await backToTheFirst();
      await pass(SEEN_MS);
      expect(screen.queryByRole('alert')).toBeNull();
      nothingWaits();
      expect(screen.getByText(ON)).toBeOnTheScreen();
    });
  });

  // Whatever the screen shows, what is saved decides.
  it('stay when the request saved is not the one confirmed', async () => {
    const phone = await phoneThatBlocks(apps('a', 'b'));
    await openBlocks(phone);
    await choose(phone, apps('b'));
    await pass(FILTER_WAIT_MS);
    await press('Confirm');
    const at = { wall: Date.now(), elapsed: mockApp.elapsed, boot: null };
    const other = { removal: apps('a'), leftMs: FULL_REQUEST_MS };
    await withStorage(phone, async (open) => unwrap(await open.blocks.saveRequest(other, at)));
    await press('Unblock');
    expect(phone.blocks).toEqual(apps('a', 'b'));
    expect(screen.getByRole('alert')).toHaveTextContent(/^flust couldn't unblock what you asked/);
    waits(20);
  });

  it('end the request without a word when they are unblocked later than flust waits', async () => {
    const phone = await phoneThatBlocks(apps('a', 'b'));
    await openBlocks(phone);
    await choose(phone, apps('b'));
    await pass(FILTER_WAIT_MS);
    phone.late = { removeBlocks: 9 * MS_PER_SECOND };
    await confirmUnblocking();
    await pass(8 * MS_PER_SECOND);
    expect(screen.getByRole('alert')).toHaveTextContent(
      "flust can't confirm that it is unblocked.",
    );
    await pass(10 * MS_PER_SECOND);
    await comeBack();
    await pass(SEEN_MS);
    expect(phone.blocks).toEqual(apps('b'));
    expect(screen.queryByRole('alert')).toBeNull();
    nothingWaits();
    expect(screen.queryByText('Confirm')).toBeNull();
    expect(await savedRequest(phone)).toBeNull();
  });

  // Unblocked late, then chosen again: the request still saved must not take it out at once.
  it('take 20 minutes again when what a request is about is added again', async () => {
    const phone = await phoneThatBlocks(apps('a', 'b'));
    await openBlocks(phone);
    await choose(phone, apps('b'));
    await waitThenSave();
    phone.blocks = apps('b');
    hold(phone, 'addBlocks');
    await choose(phone, apps('a', 'b'));
    phone.held = {};
    phone.blocks = apps('a', 'b');
    await openBlocks(phone);
    expect(screen.getByText('Waiting to unblock 1 app.')).toBeOnTheScreen();
    expect(screen.queryByText('Confirm')).toBeNull();
    waits(20);
  });

  it('are asked about again when the access never reads as given', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    await openBlocks(phone, 'never');
    expect(screen.getByText("flust can't confirm that blocking is on.")).toBeOnTheScreen();
    await press('Check access');
    expect(phone.dialogs).toBe(0);
    expect(screen.getByText(ON)).toBeOnTheScreen();
    expect(phone.calls).not.toContain('addBlocks');
  });

  it('that are gone from Screen Time can be given up with no wait', async () => {
    const phone = await phoneThatBlocks(NOTHING);
    await openBlocks(phone);
    expect(screen.getByText(INACTIVE)).toBeOnTheScreen();
    expect(screen.getByText('What you chose is no longer in Screen Time.')).toBeOnTheScreen();
    await press('Stop blocking');
    expect(screen.getByText(NONE)).toBeOnTheScreen();
    expect(phone.calls).not.toContain('clearBlocks');
  });

  it('cannot be given up with no wait while Screen Time holds them', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    Object.assign(phone.withoutAccess, { reads: false, clears: true });
    phone.removeAccess({ seen: 'next-launch' });
    await openBlocks(phone);
    await press('Stop blocking');
    phone.giveAccess({ seen: 'next-launch' });
    await openBlocks(phone);
    expect(screen.queryByText(NONE)).toBeNull();
    expect(phone.blocks).toEqual(CHOICE);
    expect(screen.getByText('Unblock everything')).toBeOnTheScreen();
  });

  it('say so when the store does not read back what it was given', async () => {
    const phone = await phoneThatBlocks(apps('a'));
    phone.keepsBlocks = false;
    await openBlocks(phone);
    await choose(phone, apps('b'));
    expect(phone.blocks).toEqual(apps('a'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      "flust couldn't apply what you chose. Try again.",
    );
    // Nothing was applied, so nothing waits either.
    nothingWaits();
    expect(screen.getByText(ON)).toBeOnTheScreen();
  });

  it('are there when only the answer of Screen Time was lost', async () => {
    const phone = await phoneThatBlocks(apps('a'));
    await openBlocks(phone);
    const add = mockApp.module?.addBlocks;
    Object.assign(mockApp.module ?? {}, {
      addBlocks: async (items: BlockedItems) => {
        await add?.(items);
        throw new Error('No answer');
      },
    });
    await choose(phone, apps('b'));
    expect(phone.blocks).toEqual(apps('a', 'b'));
    expect(screen.queryByRole('alert')).toBeNull();
    waits(20);
  });

  it('stay when the store does not take them out, and the request with them', async () => {
    const phone = await phoneThatBlocks(apps('a', 'b'));
    await openBlocks(phone);
    await choose(phone, apps('a'));
    phone.keepsBlocks = false;
    await pass(FILTER_WAIT_MS);
    await confirmUnblocking();
    expect(phone.blocks).toEqual(apps('a', 'b'));
    expect(screen.getByRole('alert')).toHaveTextContent(/^flust couldn't unblock what you asked/);
  });

  describe('at most as many as Apple takes', () => {
    const many = (count: number) => Array.from({ length: count }, (_, index) => `app${index}`);

    it('refuse a choice that is over by itself', async () => {
      const phone = await phoneThatBlocks(apps('a'));
      await openBlocks(phone);
      await choose(phone, apps(...many(51)));
      expect(phone.blocks).toEqual(apps('a'));
      expect(screen.getByRole('alert')).toHaveTextContent(/^Apple takes at most 50 apps/);
      nothingWaits();
    });

    it('keep what was taken out as a request when one is exchanged for another', async () => {
      const full = many(50);
      const phone = await phoneThatBlocks(apps(...full));
      await openBlocks(phone);
      const swapped = apps(...full.slice(1), 'new');
      await choose(phone, swapped);
      expect(phone.blocks).toEqual(apps(...full));
      expect(phone.calls).not.toContain('addBlocks');
      expect(screen.getByRole('alert')).toHaveTextContent(
        /during the wait\. Nothing was added\. Confirm first/,
      );
      expect(screen.getByText('Waiting to unblock 1 app.')).toBeOnTheScreen();
      waits(20);

      // Asked again meanwhile, nothing changes, the wait neither.
      await pass(5 * MS_PER_MINUTE);
      await choose(phone, swapped);
      expect(screen.getByRole('alert')).toHaveTextContent(
        /during the wait\. Nothing was added\. Confirm first/,
      );
      waits(15);

      await pass(15 * MS_PER_MINUTE);
      await confirmUnblocking();
      await choose(phone, swapped);
      expect(phone.blocks).toEqual(swapped);
    });

    it('leave a request for everything as it is when one more does not fit', async () => {
      const phone = await phoneThatBlocks(apps(...many(50)));
      await openBlocks(phone);
      await press('Unblock everything');
      await pass(FILTER_WAIT_MS);
      await choose(phone, apps('new'));
      expect(screen.getByRole('alert')).toHaveTextContent(/Nothing was added\. Confirm first/);
      expect(screen.getByText('You asked to unblock everything.')).toBeOnTheScreen();
      await confirmUnblocking();
      expect(phone.blocks).toEqual(NOTHING);
    });

    it('say it too when only the phone finds it', async () => {
      const phone = await phoneThatBlocks(apps('a'));
      phone.broken = { addBlocks: 'too-many' };
      await openBlocks(phone);
      await choose(phone, apps('a', 'b'));
      expect(screen.getByRole('alert')).toHaveTextContent(/^Apple takes at most 50 apps/);
    });
  });

  // Offline, Apple's request fails: it is not made when flust has its access.
  it('can be changed with no network', async () => {
    const phone = await phoneThatBlocks(apps('a'));
    phone.broken = { requestAuthorization: 'offline' };
    await openBlocks(phone);
    await choose(phone, apps('a', 'b'));
    expect(phone.blocks).toEqual(apps('a', 'b'));
    expect(phone.calls).not.toContain('requestAuthorization');
  });

  describe("while Apple's dialog for the access has no answer", () => {
    async function askedForNothing() {
      const phone = await phoneThatBlocks(apps('a', 'b'));
      await openBlocks(phone);
      await choose(phone, apps('b'));
      await waitThenSave();
      await relaunch(phone, 'never', '/settings');
      await act(async () => router.push('/blocked-apps'));
      await pass(CERTAIN_MS);
      const answer = hold(phone, 'requestAuthorization');
      phone.pickers = [];
      phone.picks = () => apps('c');
      await press('Change what is blocked');
      await pass(ASKING_SHOWN_MS);
      expect(screen.getByText(ASKED)).toBeOnTheScreen();
      return { phone, answer };
    }

    it('let a request that is ready be confirmed', async () => {
      const { phone, answer } = await askedForNothing();
      await confirmUnblocking();
      expect(screen.queryByText(ASKED)).toBeNull();
      expect(phone.blocks).toEqual(apps('b'));
      answer();
      await pass(CERTAIN_MS);
      expect(phone.pickers).toEqual([]);
    });

    it('open no picker over the screen that follows', async () => {
      const { phone, answer } = await askedForNothing();
      await act(async () => router.back());
      await pass(0);
      answer();
      await pass(CERTAIN_MS);
      expect(phone.pickers).toEqual([]);
      expect(phone.blocks).toEqual(apps('a', 'b'));
    });
  });

  it('need the access, and nothing opens without it', async () => {
    const phone = await newPhone();
    phone.answers = 'refuse';
    await launch(phone, '/blocked-apps');
    await choose(phone, CHOICE, 'Choose what to block');
    await pass(CERTAIN_MS);
    expect(phone.pickers).toEqual([]);
    expect(phone.blocks).toEqual(NOTHING);
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Without access to Screen Time, flust can't block anything.",
    );
  });

  async function eraseAll() {
    await press('Erase your data');
    await press('Erase everything');
    await pass(STEP_LIMIT_MS);
  }

  it('go with everything else when it is erased', async () => {
    const phone = await phoneThatBlocks(CHOICE, HELD);
    await relaunch(phone, 0, '/erase');
    await eraseAll();
    expect(phone.blocks).toEqual(NOTHING);
    expect(phone.policy).toBe('none');
    expect(screen.getByText('Start')).toBeOnTheScreen();
  });

  it('may be left by an erase, which says so, and then take the wait', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    phone.broken = { clearBlocks: 'not-cleared' };
    await relaunch(phone, 0, '/erase');
    await eraseAll();
    expect(screen.getByText(FILTER_LEFT)).toBeOnTheScreen();
    phone.broken = {};
    await press('Continue');
    await seedJourney(phone.storage, journeyOf(NOW));
    await openBlocks(phone);
    expect(screen.getByText(ON)).toBeOnTheScreen();
    await press('Unblock everything');
    waits(20);
  });

  describe('after a restore', () => {
    async function restore(phone: Phone) {
      await relaunch(phone, 0, '/restore');
      await press('Choose the file');
      await fireEvent.changeText(screen.getByLabelText('Passphrase'), 'correct horse battery');
      await press('Restore');
      await press('Replace');
      await pass(CERTAIN_MS);
    }

    it('stay on the same iPhone, with a new wait', async () => {
      const phone = await phoneThatBlocks(CHOICE);
      mockApp.backup = await backupOf(phone);
      await openBlocks(phone);
      await press('Unblock everything');
      await pass(FILTER_WAIT_MS - MS_PER_MINUTE);
      await restore(phone);
      expect(phone.blocks).toEqual(CHOICE);
      await openBlocks(phone);
      expect(screen.getByText(ON)).toBeOnTheScreen();
      nothingWaits();
      await press('Unblock everything');
      waits(20);
    });

    it('are still to be chosen again when the access was removed before it', async () => {
      const phone = await phoneThatBlocks(CHOICE);
      mockApp.backup = await backupOf(phone);
      phone.removeAccess({ seen: 'at-once' });
      await openBlocks(phone);
      await restore(phone);
      phone.giveAccess({ seen: 'next-launch' });
      await openBlocks(phone);
      expect(screen.queryByText(ON)).toBeNull();
      expect(screen.getByText('Blocking may not work any more.')).toBeOnTheScreen();
    });

    it('are to be chosen again on another iPhone, since the backup has nothing of them', async () => {
      const first = await phoneThatBlocks(CHOICE);
      await openBlocks(first);
      await press('Unblock everything');
      mockApp.backup = await backupOf(first);
      expect(new TextDecoder().decode(mockApp.backup)).not.toMatch(/insta|social|blocks-/);

      const second = await newPhone();
      await restore(second);
      await openBlocks(second);
      expect(screen.getByText(NONE)).toBeOnTheScreen();
      await press('Learn more');
      expect(screen.getByText(/^Your backup doesn't keep this choice/)).toBeOnTheScreen();
      expect(second.calls).not.toContain('requestAuthorization');
    });
  });

  it('close the picker when flust locks', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    mockApp.security = { kind: 'passcode' };
    await withStorage(phone, (open) => open.lock.saveSettings({ enabled: true, delay: 0 }));
    await relaunch(phone, 0, '/');
    await press('Enter passcode');
    await act(async () => router.push('/blocked-apps'));
    await pass(CERTAIN_MS);
    phone.picks = () => NOTHING;
    const done = hold(phone, 'pickBlocks');
    await press('Change what is blocked');
    // The picker no longer counts as a system screen, which would hold the lock back.
    await pass(UNANSWERED_MS);
    await become('background');
    await pass(0);
    await comeBack();
    await pass(0);
    expect(screen.getByText('Enter passcode')).toBeOnTheScreen();
    expect(phone.calls).toContain('closePicker');
    done();
    await pass(CERTAIN_MS);
    expect(await savedRequest(phone)).toBeNull();
    expect(phone.blocks).toEqual(CHOICE);
  });

  it('do not exist on Android', async () => {
    const phone = await phoneThatBlocks(CHOICE);
    jest.replaceProperty(Platform, 'OS', 'android');
    mockApp.module = null;
    await launch(phone, '/settings');
    expect(screen.queryByText('Blocked apps')).toBeNull();
    await act(async () => router.push('/blocked-apps'));
    await pass(0);
    expect(screen.queryByText('Blocked apps')).toBeNull();
    expect(phone.calls).toEqual([]);
  });
});

describe('the setting that keeps apps from being deleted', () => {
  const TITLE = 'Keep apps from being deleted';
  const ABOUT = 'You asked to be able to delete apps again.';
  const MAY_NOT_WORK = 'This setting may not work any more.';
  const CANNOT_CONFIRM_SETTING = "flust can't confirm that this setting is on.";
  const CANNOT_CONFIRM_SETTING_OFF = "flust can't confirm that this setting is off.";
  const STAYS = "flust couldn't turn off this setting. It stays on. Try again.";
  const LEFT = /^flust no longer has access to Screen Time, and this setting is still there/;
  const keptSwitch = () => screen.getByRole('switch', { name: TITLE });

  async function phoneThatKeeps(state: Partial<ScreenTimeState> = {}) {
    const phone = await newPhone({ authorization: 'approved', ...state });
    phone.keptApps = 'current';
    await withStorage(phone, async (open) => unwrap(await open.keptApps.saveWanted(true)));
    return phone;
  }

  async function openFilter(phone: Phone, settlesAfter: number | 'never' = 0) {
    await relaunch(phone, settlesAfter, '/filter');
    await pass(CERTAIN_MS);
  }

  async function toggle() {
    await fireEvent.press(keptSwitch());
    await pass(0);
  }

  async function confirmTurningOff() {
    await press('Confirm');
    expect(screen.getByText('Let apps be deleted again?')).toBeOnTheScreen();
    await press('Turn off');
  }

  const waits = (minutes: number) =>
    expect(screen.getByLabelText(`You can confirm in ${minutes} min.`)).toBeOnTheScreen();
  const nothingWaits = () => expect(screen.queryByLabelText(/^You can confirm in/)).toBeNull();
  // What VoiceOver reads from now on.
  function listen() {
    const announced = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => undefined)
      .mockClear();
    return () => announced.mock.calls.map(([text]) => text);
  }

  // Turned off by a confirmed request, without the access and with the store still holding it.
  async function phoneThatIsLeft(state: Partial<ScreenTimeState> = {}) {
    const phone = await phoneThatKeeps(state);
    phone.withoutAccess.clears = false;
    phone.removeAccess({ seen: 'at-once' });
    await openFilter(phone);
    await toggle();
    await pass(FILTER_WAIT_MS);
    await confirmTurningOff();
    expect(phone.keptApps).toBe('current');
    expect(screen.getByText(LEFT)).toBeOnTheScreen();
    return phone;
  }

  const savedKept = async (phone: Phone) =>
    unwrap(await withStorage(phone, (open) => open.keptApps.loadWanted()));

  it('is off at first, turns on at once, and leaves the filter off', async () => {
    const phone = await newPhone();
    await launch(phone, '/filter');
    expect(keptSwitch()).not.toBeChecked();
    expect(screen.getByText('This covers every app, flust too.')).toBeOnTheScreen();
    const details = [/^To be able to delete apps again, you wait 20 minutes/, /^In Settings, you/];
    for (const text of details) expect(screen.queryByText(text)).toBeNull();
    await press('Learn more');
    for (const text of details) expect(screen.getByText(text)).toBeOnTheScreen();

    await toggle();
    expect(phone.dialogs).toBe(1);
    expect(phone.keptApps).toBe('current');
    expect(keptSwitch()).toBeChecked();
    expect(theSwitch()).not.toBeChecked();
    expect(phone.policy).toBe('none');
    expect(phone.calls).not.toContain('turnOn');
    // Turning it on never clears anything.
    expect(phone.calls).not.toContain('releaseApps');
    nothingWaits();

    await openFilter(phone);
    expect(keptSwitch()).toBeChecked();
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
  });

  it('turns off only after 20 minutes and a confirmation', async () => {
    const phone = await phoneThatKeeps();
    await openFilter(phone);
    await toggle();
    expect(screen.getByText(ABOUT)).toBeOnTheScreen();
    waits(20);
    expect(keptSwitch()).toBeChecked();
    expect(keptSwitch()).toBeDisabled();
    await pass(FILTER_WAIT_MS - MS_PER_MINUTE);
    expect(screen.queryByText('Confirm')).toBeNull();
    await pass(MS_PER_MINUTE);
    expect(phone.keptApps).toBe('current');
    expect(phone.calls).not.toContain('releaseApps');
    await confirmTurningOff();
    expect(phone.keptApps).toBe('none');
    expect(keptSwitch()).not.toBeChecked();
    nothingWaits();
    await openFilter(phone);
    expect(keptSwitch()).not.toBeChecked();
    expect(keptSwitch()).toBeEnabled();
  });

  it('stays when the request is cancelled or not confirmed in time', async () => {
    const phone = await phoneThatKeeps();
    await openFilter(phone);
    await toggle();
    await press('Cancel the request');
    nothingWaits();

    await toggle();
    await pass(FILTER_WAIT_MS);
    expect(screen.getByText('Confirm')).toBeOnTheScreen();
    await pass(FULL_REQUEST_MS - FILTER_WAIT_MS);
    expect(screen.queryByText('Confirm')).toBeNull();
    expect(keptSwitch()).toBeChecked();
    expect(phone.calls).not.toContain('releaseApps');
  });

  it('says what was asked aloud, and when it can be confirmed', async () => {
    const phone = await phoneThatKeeps();
    await openFilter(phone);
    const said = listen();
    await toggle();
    expect(said()).toEqual([`${ABOUT} You can confirm in 20 min.`]);
    await pass(FILTER_WAIT_MS);
    expect(said()).toHaveLength(2);
    expect(said()[1]).toMatch(/^You asked to be able to delete apps again\. Confirm within/);
    // Under the other one, whose place does not change as the wait ends.
    const answers = screen.getAllByRole('button', { name: /^(Confirm|Cancel the request)$/ });
    expect(answers.map((one) => one.props.accessibilityHint as unknown)).toEqual([TITLE, TITLE]);
    expect(answers[0]).toHaveTextContent('Cancel the request');
    expect(answers[1]).toHaveTextContent('Confirm');
  });

  it('goes on waiting through a restart', async () => {
    const phone = await phoneThatKeeps();
    await openFilter(phone);
    await toggle();
    await pass(10 * MS_PER_MINUTE);
    await openFilter(phone);
    waits(10);
    await pass(10 * MS_PER_MINUTE);
    await confirmTurningOff();
    expect(phone.keptApps).toBe('none');
  });

  describe('with the filter', () => {
    // The countdown and the buttons of the filter come first, and its own are in its row.
    it('each wait and stop on their own, on the same screen', async () => {
      const phone = await phoneThatKeeps({ policy: 'current' });
      await openFilter(phone);
      await toggle();
      await pass(5 * MS_PER_MINUTE);
      await fireEvent.press(theSwitch());
      await pass(0);
      waits(20);
      waits(15);
      expect(screen.getByText('The filter stays on')).toBeOnTheScreen();
      expect(screen.getByText(ABOUT)).toBeOnTheScreen();
      const cancels = screen.getAllByRole('button', { name: 'Cancel the request' });
      expect(cancels.map((button) => button.props.accessibilityHint as unknown)).toEqual([
        TITLE,
        undefined,
      ]);

      await pass(15 * MS_PER_MINUTE);
      await confirmTurningOff();
      expect(phone.keptApps).toBe('none');
      expect(phone.policy).toBe('current');
      expect(phone.calls).not.toContain('turnOff');
      waits(5);

      await pass(5 * MS_PER_MINUTE);
      await press('Confirm');
      expect(screen.getByText('Turn the filter off?')).toBeOnTheScreen();
      await press('Turn off');
      expect(phone.policy).toBe('none');
    });

    it('stays on when the filter is turned off', async () => {
      const phone = await phoneThatKeeps({ policy: 'current' });
      await openFilter(phone);
      await expectTheWait(phone);
      expect(phone.keptApps).toBe('current');
      expect(keptSwitch()).toBeChecked();
      expect(phone.calls).not.toContain('releaseApps');
    });

    it('cancels its own request alone', async () => {
      const phone = await phoneThatKeeps({ policy: 'current' });
      await openFilter(phone);
      await toggle();
      await pass(5 * MS_PER_MINUTE);
      await fireEvent.press(theSwitch());
      await pass(0);
      const [own] = screen.getAllByRole('button', { name: 'Cancel the request' });
      await fireEvent.press(own as NonNullable<typeof own>);
      await pass(0);
      waits(20);
      expect(screen.queryByText(ABOUT)).toBeNull();
      expect(keptSwitch()).toBeEnabled();
    });

    it('asks for the access one at a time', async () => {
      const phone = await newPhone();
      await launch(phone, '/filter');
      const answer = hold(phone, 'requestAuthorization');
      await toggle();
      expect(theSwitch()).toBeDisabled();
      await pass(ASKING_SHOWN_MS);
      expect(screen.getAllByText(ASKED)).toHaveLength(1);
      answer();
      await pass(0);
      expect(screen.queryByText(ASKED)).toBeNull();
      expect(theSwitch()).toBeEnabled();
      expect(phone.keptApps).toBe('current');
      expect(phone.policy).toBe('none');
    });

    it('says before it asks for the access that the filter can come back', async () => {
      const RETURNS = 'The filter can come back if you give flust access to Screen Time again.';
      const phone = await newPhone({ authorization: 'approved', policy: 'current' });
      phone.withoutAccess.clears = false;
      await openFilter(phone);
      expect(screen.queryByText(RETURNS)).toBeNull();
      phone.removeAccess({ seen: 'at-once' });
      await comeBack();
      await pass(CERTAIN_MS);
      await waitThenTurnOff();
      expect(phone.policy).toBe('current');
      expect(screen.getByText(RETURNS)).toBeOnTheScreen();
      await toggle();
      expect(phone.keptApps).toBe('current');
      expect(screen.queryByText(RETURNS)).toBeNull();
    });

    it('leaves the filter free once the screen is left, whatever Apple does not answer', async () => {
      const phone = await newPhone();
      await launch(phone, '/settings');
      await act(async () => router.push('/filter'));
      await pass(0);
      hold(phone, 'requestAuthorization');
      await toggle();
      await pass(ASKING_SHOWN_MS);
      expect(theSwitch()).toBeDisabled();
      await act(async () => router.back());
      await pass(0);
      await act(async () => router.push('/filter'));
      await pass(0);
      expect(theSwitch()).toBeEnabled();
      expect(keptSwitch()).toBeEnabled();
      expect(screen.queryByText(ASKED)).toBeNull();
    });

    it('leaves the filter free when the screen is left at once', async () => {
      const phone = await newPhone();
      await launch(phone, '/settings');
      await act(async () => router.push('/filter'));
      await pass(0);
      hold(phone, 'requestAuthorization');
      await toggle();
      await pass(ASKING_SHOWN_MS / 2);
      await act(async () => router.back());
      await pass(ASKING_SHOWN_MS);
      await act(async () => router.push('/filter'));
      await pass(0);
      expect(theSwitch()).toBeEnabled();
      expect(screen.queryByText(ASKED)).toBeNull();
    });

    it('shows the filter that comes back with the access', async () => {
      const phone = await newPhone({ authorization: 'approved', policy: 'current' });
      phone.withoutAccess.clears = false;
      phone.removeAccess({ seen: 'at-once' });
      await openFilter(phone);
      await waitThenTurnOff();
      expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
      await toggle();
      expect(phone.keptApps).toBe('current');
      expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    });

    it('keeps the sheet of the filter from opening over the dialog', async () => {
      const phone = await phoneThatKeeps({ policy: 'current' });
      phone.removeAccess({ seen: 'at-once' });
      await openFilter(phone);
      const answer = hold(phone, 'requestAuthorization');
      const button = () => screen.getByRole('button', { name: 'Turn the filter back on' });
      expect(button()).toBeEnabled();
      await press('Turn back on');
      expect(button()).toBeDisabled();
      answer();
      await pass(0);
      expect(keptSwitch()).toBeChecked();
    });

    it('lets the filter be read again while it asks for the access', async () => {
      const phone = await newPhone();
      phone.broken = { getState: 'unavailable' };
      await openFilter(phone);
      const answer = hold(phone, 'requestAuthorization');
      await toggle();
      phone.broken = {};
      await press('Try again');
      expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
      answer();
      await pass(0);
      expect(phone.keptApps).toBe('current');
    });

    it('can be read again and finished while the filter asks for the access', async () => {
      const phone = await phoneThatIsLeft();
      const answer = hold(phone, 'requestAuthorization');
      await turnOnFromTheSwitch();
      phone.broken = { getKeptApps: 'unavailable' };
      const finishing = screen.getByRole('button', { name: 'Give access again' });
      expect(finishing).toBeEnabled();
      await comeBack();
      await pass(CERTAIN_MS);
      phone.broken = {};
      await press('Try again');
      expect(screen.getByText(LEFT)).toBeOnTheScreen();
      await press('Give access again');
      answer();
      await pass(0);
      expect(phone.dialogs).toBe(1);
      expect(phone.keptApps).toBe('none');
      expect(phone.policy).toBe('current');
    });

    it('cannot ask for the access while the filter does', async () => {
      const phone = await newPhone();
      await launch(phone, '/filter');
      const answer = hold(phone, 'requestAuthorization');
      await turnOnFromTheSwitch();
      expect(keptSwitch()).toBeDisabled();
      answer();
      await pass(0);
      expect(keptSwitch()).toBeEnabled();
      expect(phone.policy).toBe('current');
      expect(phone.keptApps).toBe('none');
    });
  });

  describe('a turning off that fails', () => {
    it('is said, and can be tried again at once, with no other request', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone);
      await toggle();
      await pass(FILTER_WAIT_MS);
      phone.broken = { releaseApps: 'not-cleared' };
      const said = listen();
      await confirmTurningOff();
      expect(screen.getByText(STAYS)).toBeOnTheScreen();
      expect(said()).toEqual([STAYS]);
      expect(keptSwitch()).toBeChecked();
      expect(phone.keptApps).toBe('current');
      nothingWaits();

      await press('Try again');
      expect(said()).toEqual([STAYS, STAYS]);
      await toggle();
      expect(screen.getByText(STAYS)).toBeOnTheScreen();
      nothingWaits();
      expect(await savedKept(phone)).toBe('off');

      phone.broken = {};
      await press('Try again');
      expect(phone.keptApps).toBe('none');
      expect(screen.queryByText(STAYS)).toBeNull();
      expect(keptSwitch()).not.toBeChecked();
      expect(phone.calls).not.toContain('requestAuthorization');
    });

    it('ends its request even when Screen Time does not answer', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone);
      await toggle();
      await pass(FILTER_WAIT_MS);
      phone.broken = { releaseApps: 'unavailable', getKeptApps: 'unavailable' };
      await confirmTurningOff();
      await pass(CERTAIN_MS);
      expect(await savedKept(phone)).toBe('off');
      // Nothing that could still be taken back.
      expect(screen.queryByText('Cancel the request')).toBeNull();
      expect(screen.queryByText('Confirm')).toBeNull();
      expect(screen.queryByText("If you don't confirm, nothing changes.")).toBeNull();
      expect(screen.getByRole('alert')).toHaveTextContent(CANNOT_CONFIRM_SETTING_OFF);
      phone.broken = {};
      await press('Try again');
      expect(phone.keptApps).toBe('none');
      expect(screen.queryByRole('alert')).toBeNull();
      // Nor is that failure said again later.
      await toggle();
      await pass(CERTAIN_MS);
      expect(keptSwitch()).toBeChecked();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('keeps its request when the turning off could not be saved', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone);
      await toggle();
      await pass(FILTER_WAIT_MS);
      phone.broken = { getKeptApps: 'unavailable' };
      const db = await phone.storage.rawDatabase();
      await db.exec(`CREATE TRIGGER full BEFORE UPDATE ON setting
        WHEN NEW.key = 'kept-apps-wanted' BEGIN SELECT RAISE(ABORT, 'disk full'); END;`);
      await confirmTurningOff();
      expect(await savedKept(phone)).toBe('on');
      expect(phone.calls).not.toContain('releaseApps');
      expect(screen.getByText('Cancel the request')).toBeOnTheScreen();
      await db.exec('DROP TRIGGER full');
      await db.close();
      phone.broken = {};
      await confirmTurningOff();
      expect(phone.keptApps).toBe('none');
    });

    it('is finished by itself at the next launch or return to flust', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone);
      await toggle();
      await pass(FILTER_WAIT_MS);
      phone.broken = { releaseApps: 'not-cleared' };
      await confirmTurningOff();
      await relaunch(phone, 0, '/filter');
      await pass(CERTAIN_MS);
      await comeBack();
      await pass(0);
      expect(screen.getByText(STAYS)).toBeOnTheScreen();
      phone.broken = {};
      await comeBack();
      await pass(0);
      expect(phone.keptApps).toBe('none');
      expect(keptSwitch()).not.toBeChecked();
    });

    // Another request, such as one made since on another connection: its own wait is not over.
    it('leaves it on when the request saved is not the one confirmed', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone);
      await toggle();
      await pass(FILTER_WAIT_MS);
      await withStorage(phone, async (open) => {
        const at = { wall: Date.now(), elapsed: mockApp.elapsed, boot: null };
        unwrap(await open.keptApps.saveRequest({ leftMs: FULL_REQUEST_MS }, at));
      });
      await confirmTurningOff();
      expect(phone.calls).not.toContain('releaseApps');
      expect(phone.keptApps).toBe('current');
      waits(20);
    });

    it('ends its request without a word when it goes through later than flust waits', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone);
      await toggle();
      await pass(FILTER_WAIT_MS);
      phone.late = { releaseApps: 9 * MS_PER_SECOND };
      await confirmTurningOff();
      await pass(8 * MS_PER_SECOND);
      expect(screen.getByRole('alert')).toHaveTextContent(CANNOT_CONFIRM_SETTING_OFF);
      await pass(10 * MS_PER_SECOND);
      expect(phone.keptApps).toBe('none');
      expect(keptSwitch()).not.toBeChecked();
      expect(screen.queryByText('Confirm')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('is not taken for done when the access reads as neither given nor removed', async () => {
      const phone = await phoneThatKeeps();
      Object.assign(phone.withoutAccess, { reads: false, clears: false });
      await openFilter(phone, 'never');
      expect(screen.getByText(CANNOT_CONFIRM_SETTING)).toBeOnTheScreen();
      await toggle();
      await pass(FILTER_WAIT_MS);
      await confirmTurningOff();
      expect(screen.getByText(CANNOT_CONFIRM_SETTING_OFF)).toBeOnTheScreen();
      expect(phone.keptApps).toBe('current');
      nothingWaits();

      await press('Check access');
      expect(phone.keptApps).toBe('none');
      expect(screen.queryByText(CANNOT_CONFIRM_SETTING_OFF)).toBeNull();
      expect(keptSwitch()).not.toBeChecked();
      expect(phone.calls).not.toContain('keepApps');
    });

    it('can be finished with no other wait once the access is given again', async () => {
      const phone = await phoneThatIsLeft();
      await press('Give access again');
      expect(phone.dialogs).toBe(1);
      expect(phone.keptApps).toBe('none');
      expect(screen.queryByText(LEFT)).toBeNull();
      expect(keptSwitch()).not.toBeChecked();
    });

    it('can be tried again at once when that fails too', async () => {
      const phone = await phoneThatIsLeft();
      phone.broken = { releaseApps: 'not-cleared' };
      await press('Give access again');
      expect(screen.getByText(STAYS)).toBeOnTheScreen();
      expect(keptSwitch()).toBeChecked();
      phone.broken = {};
      await toggle();
      expect(phone.keptApps).toBe('none');
      nothingWaits();
    });

    it('is finished by itself when the filter gets the access back', async () => {
      const phone = await phoneThatIsLeft();
      await turnOnFromTheSwitch();
      expect(phone.policy).toBe('current');
      expect(phone.keptApps).toBe('none');
      expect(screen.queryByText(LEFT)).toBeNull();
      expect(keptSwitch()).not.toBeChecked();
      await comeBack();
      await pass(0);
      expect(keptSwitch()).not.toBeChecked();
      expect(phone.calls).not.toContain('keepApps');
    });

    it('is finished by itself when the access comes back in Settings', async () => {
      const phone = await phoneThatIsLeft();
      phone.giveAccess({ seen: 'at-once' });
      await comeBack();
      await pass(0);
      expect(phone.keptApps).toBe('none');
      expect(screen.queryByText(LEFT)).toBeNull();
      expect(keptSwitch()).not.toBeChecked();
    });
  });

  // A developer reports a setting that stays although it was turned off.
  describe('once turned off', () => {
    const released = (phone: Phone) => phone.calls.filter((name) => name === 'releaseApps').length;

    async function turnedOff() {
      const phone = await phoneThatKeeps();
      await openFilter(phone);
      await toggle();
      await pass(FILTER_WAIT_MS);
      await confirmTurningOff();
      return phone;
    }

    it('is cleared again once at each launch, without a word', async () => {
      const phone = await turnedOff();
      for (let run = 0; run < 2; run += 1) {
        await relaunch(phone, 0, '/filter');
        const said = listen();
        await pass(CERTAIN_MS);
        await comeBack();
        await pass(0);
        const before = released(phone);
        expect(before).toBeGreaterThan(0);
        phone.calls.length = 0;
        await comeBack();
        await pass(CERTAIN_MS);
        expect(released(phone)).toBe(0);
        expect(said()).toEqual([]);
        expect(keptSwitch()).not.toBeChecked();
        expect(keptSwitch()).toBeEnabled();
      }
    });

    it('is cleared with the access, even when it reads as given only later', async () => {
      const phone = await turnedOff();
      await relaunch(phone, 'never', '/');
      await pass(CERTAIN_MS);
      expect(phone.authorization).toBe('not-determined');
      phone.giveAccess({ seen: 'at-once' });
      phone.calls.length = 0;
      await act(async () => router.push('/filter'));
      await pass(0);
      expect(released(phone)).toBe(1);
      await comeBack();
      await pass(CERTAIN_MS);
      expect(released(phone)).toBe(1);
    });

    it('can be turned on again, and is then left alone at launch', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone);
      await toggle();
      await pass(FILTER_WAIT_MS);
      await confirmTurningOff();
      await toggle();
      expect(phone.keptApps).toBe('current');
      const before = released(phone);
      await openFilter(phone);
      expect(released(phone)).toBe(before);
      expect(keptSwitch()).toBeChecked();
    });

    it('changes nothing for who has never used it, nor for what an erase or a restore left', async () => {
      const unused = await newPhone({ authorization: 'approved' });
      await openFilter(unused);
      expect(released(unused)).toBe(0);
      const found = await newPhone({ authorization: 'approved' });
      found.keptApps = 'current';
      await openFilter(found);
      expect(released(found)).toBe(0);
      expect(keptSwitch()).toBeChecked();
    });
  });

  describe('without the access to Screen Time', () => {
    it('does not turn on, and says why', async () => {
      const phone = await newPhone();
      phone.answers = 'refuse';
      await launch(phone, '/filter');
      await toggle();
      await pass(CERTAIN_MS);
      expect(phone.keptApps).toBe('none');
      expect(keptSwitch()).not.toBeChecked();
      expect(screen.getByRole('alert')).toHaveTextContent(
        "Without access to Screen Time, flust can't keep apps from being deleted.",
      );
    });

    it('says nothing of a dialog the person closed', async () => {
      const phone = await newPhone();
      phone.answers = 'close';
      await launch(phone, '/filter');
      await toggle();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(keptSwitch()).not.toBeChecked();
    });

    it('says what to do when the access cannot be asked for', async () => {
      const phone = await newPhone();
      phone.broken = { requestAuthorization: 'no-passcode' };
      await launch(phone, '/filter');
      await toggle();
      expect(screen.getByRole('alert')).toHaveTextContent(/^This iPhone has no passcode/);
    });

    it('shows that it may not work once it is removed, and asks again only after a tap', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone);
      phone.removeAccess({ seen: 'at-once' });
      await comeBack();
      await pass(CERTAIN_MS);
      expect(screen.getByText(MAY_NOT_WORK)).toBeOnTheScreen();
      expect(phone.calls).not.toContain('requestAuthorization');
      await press('Turn back on');
      expect(phone.dialogs).toBe(1);
      expect(screen.queryByText(MAY_NOT_WORK)).toBeNull();
      expect(keptSwitch()).toBeChecked();
    });

    it('can be turned off while Apple does not answer another wish', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone, 'never');
      await toggle();
      await pass(FILTER_WAIT_MS);
      hold(phone, 'requestAuthorization');
      const said = listen();
      await press('Check access');
      await pass(ASKING_SHOWN_MS);
      expect(said()).toEqual([ASKED]);
      await confirmTurningOff();
      expect(phone.keptApps).toBe('none');
      expect(screen.queryByText(ASKED)).toBeNull();
    });

    it('takes the wait when it cannot be confirmed, whatever Apple does not answer', async () => {
      const phone = await phoneThatKeeps();
      await openFilter(phone, 'never');
      const answer = hold(phone, 'requestAuthorization');
      await press('Check access');
      await pass(ASKING_SHOWN_MS);
      expect(screen.getByText(ASKED)).toBeOnTheScreen();
      // The way out takes the other wish back.
      await toggle();
      waits(20);
      expect(screen.queryByText(ASKED)).toBeNull();
      answer();
      await pass(FILTER_WAIT_MS);
      await confirmTurningOff();
      expect(phone.keptApps).toBe('none');
      expect(phone.calls).not.toContain('keepApps');
    });
  });

  it('says when it is gone from Screen Time', async () => {
    const phone = await phoneThatKeeps();
    phone.keptApps = 'none';
    await openFilter(phone);
    expect(screen.getByText(MAY_NOT_WORK)).toBeOnTheScreen();
    expect(screen.getByText('It is no longer in Screen Time.')).toBeOnTheScreen();
  });

  it('says so when it could not be turned on, and nothing more when the store lost it', async () => {
    const phone = await newPhone({ authorization: 'approved' });
    phone.broken = { keepApps: 'not-applied' };
    await openFilter(phone);
    await toggle();
    expect(screen.getByRole('alert')).toHaveTextContent(
      "flust couldn't turn on this setting. Try again.",
    );
    expect(keptSwitch()).not.toBeChecked();
    expect(await savedKept(phone)).toBeNull();
  });

  it('says no more that it could not be turned on once it has read as on', async () => {
    const phone = await newPhone({ authorization: 'approved' });
    phone.broken = { keepApps: 'not-applied' };
    await openFilter(phone);
    await toggle();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    // Applied after all.
    phone.keptApps = 'current';
    await comeBack();
    await pass(0);
    expect(keptSwitch()).toBeChecked();
    phone.keptApps = 'none';
    await comeBack();
    await pass(CERTAIN_MS);
    expect(screen.getByText(MAY_NOT_WORK)).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('can be read again when Screen Time does not answer', async () => {
    const UNKNOWN = "flust can't tell whether this setting is on.";
    const phone = await phoneThatKeeps();
    phone.broken = { getKeptApps: 'unavailable' };
    await openFilter(phone);
    expect(screen.getByText(UNKNOWN)).toBeOnTheScreen();
    expect(keptSwitch()).toBeDisabled();
    const said = listen();
    await press('Try again');
    expect(said()).toEqual([UNKNOWN]);
    phone.broken = {};
    await press('Try again');
    expect(keptSwitch()).toBeChecked();
    expect(keptSwitch()).toBeEnabled();
  });

  async function eraseAll() {
    await press('Erase your data');
    await press('Erase everything');
    await pass(STEP_LIMIT_MS);
  }

  it('goes with everything else when it is erased, with no wait', async () => {
    const phone = await phoneThatKeeps();
    await relaunch(phone, 0, '/erase');
    await eraseAll();
    expect(phone.keptApps).toBe('none');
    expect(screen.getByText('Start')).toBeOnTheScreen();
  });

  it('may be left by an erase, which says so and can try again', async () => {
    const phone = await phoneThatKeeps();
    phone.broken = { releaseApps: 'not-cleared' };
    await relaunch(phone, 0, '/erase');
    await eraseAll();
    expect(screen.getByText(FILTER_LEFT)).toBeOnTheScreen();
    phone.broken = {};
    await press('Try again');
    await pass(STEP_LIMIT_MS);
    expect(phone.keptApps).toBe('none');
    expect(screen.queryByText(FILTER_LEFT)).toBeNull();
  });

  it('stays through a restore, with a new wait, and is not in the backup', async () => {
    const phone = await phoneThatKeeps();
    await openFilter(phone);
    await toggle();
    mockApp.backup = await backupOf(phone);
    expect(new TextDecoder().decode(mockApp.backup)).not.toMatch(/kept-apps/);
    await pass(FILTER_WAIT_MS - MS_PER_MINUTE);
    await relaunch(phone, 0, '/restore');
    await press('Choose the file');
    await fireEvent.changeText(screen.getByLabelText('Passphrase'), 'correct horse battery');
    await press('Restore');
    await press('Replace');
    await pass(CERTAIN_MS);
    expect(phone.keptApps).toBe('current');
    await openFilter(phone);
    expect(keptSwitch()).toBeChecked();
    nothingWaits();
    await toggle();
    waits(20);
  });

  it('does not exist on Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const phone = await newPhone();
    await launch(phone, '/filter');
    expect(screen.queryByRole('switch', { name: TITLE })).toBeNull();
    expect(phone.calls).toEqual([]);
  });
});
