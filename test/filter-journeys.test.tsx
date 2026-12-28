import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState, Platform } from 'react-native';

import { openStorage } from '@/data/open-storage';
import type { NativeScreenTime } from '@/data/screen-time-bridge';
import type { StorageService } from '@/data/storage-service';
import { FILTER_WAIT_MS } from '@/domain/filter-request';
import type { ScreenTimeState } from '@/domain/screen-time';
import { MS_PER_MINUTE } from '@/domain/time';
import { ASKING_SHOWN_MS, DOUBT_READS, DOUBT_STEP_MS } from '@/features/filter/screen-time-filter';
import { SEEN_MS } from '@/features/filter/use-last-failure';
import type { DeviceSecurity } from '@/features/lock/local-auth';
import { UNANSWERED_MS } from '@/features/lock/unanswered';
import { createEraseSteps, STEP_LIMIT_MS, type EraseSteps } from '@/lib/erase-steps';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeScreenTime, hold, type FakePhone } from './fakes/fake-screen-time';
import { createFakeStorage } from './fakes/fake-storage';
import { seedJourney } from './seed';

// Whole journeys with the iPhone filter, through the real app: every route, every gate and the real
// database, over a stand-in for the phone that follows what Apple documents
// (test/fakes/fake-screen-time.ts). A test that names a possibility covers a behavior Apple does
// not document, which docs/development/manual-checklist.md checks on a real iPhone.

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
const FILTER_LEFT = "flust couldn't turn off Apple's filter. It may still be on.";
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
      screen.getAllByText(/While it is on, private browsing in Safari is disabled/),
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
    expect(screen.getByText("flust still couldn't turn it off.")).toBeOnTheScreen();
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
