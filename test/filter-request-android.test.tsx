import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import { createStorageService, type StorageService } from '@/data/storage-service';
import { FILTER_WAIT_MS } from '@/domain/filter-request';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/domain/time';
import { createEraseSteps } from '@/lib/erase-steps';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';
import { seedJourney } from './seed';

// The request to weaken the Android filter, with its screen open twice: a tap on a reminder opens
// another home over it, and it stays mounted. The real app and the real database, over a stand-in
// for the module. test/filter-journeys.test.tsx has the same for the iPhone.

const ON = {
  available: true,
  consent: true,
  running: true,
  enabled: true,
  stopReason: null as string | null,
  youtubeStrict: true,
  strictPrivateDns: false,
  otherVpn: false,
  silence: null,
  alwaysOn: null,
  lockdown: null,
  pausedIfUnused: null,
};
const OFF = { ...ON, running: false, enabled: false };

const mockSteps = createEraseSteps();
const mockApp: {
  service: StorageService | null;
  filter: typeof ON;
  marker: boolean;
  elapsed: number;
  boot: number;
  tapReminder: (route: '/' | '/check-in') => void;
} = {
  service: null,
  filter: ON,
  marker: false,
  elapsed: 3_600_000,
  boot: 4,
  tapReminder: () => undefined,
};
const mockStart = async ({ youtubeStrict }: { youtubeStrict: boolean }) => {
  mockApp.filter = { ...ON, youtubeStrict };
  return true;
};
const mockStop = async () => {
  mockApp.filter = OFF;
};

jest.mock('@/data/native', () => ({
  storageService: {
    open: () => mockApp.service?.open(),
    reset: (storage: Storage | null) => mockApp.service?.reset(storage),
    prepareRestore: (storage: Parameters<StorageService['prepareRestore']>[0], plain: Uint8Array) =>
      mockApp.service?.prepareRestore(storage, plain),
    commitRestore: (storage: Storage) => mockApp.service?.commitRestore(storage),
  },
  eraseMarker: {
    exists: async () => mockApp.marker,
    write: async () => void (mockApp.marker = true),
    remove: async () => void (mockApp.marker = false),
  },
  eraseFilter: () => mockStop(),
  eraseSteps: {
    run: (step: () => Promise<unknown>) => mockSteps.run(step),
    unfinished: () => mockSteps.unfinished(),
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
  const filter = {
    getStatus: () => mockApp.filter,
    takePlace: async () => true,
    requestConsent: async () => true,
    start: (settings: Parameters<typeof mockStart>[0]) => mockStart(settings),
    stop: () => mockStop(),
    resume: async () => true,
    describe: async () => undefined,
    measure: async () => null,
    openUnusedAppSettings: async () => true,
  };
  return {
    ...actual,
    requireOptionalNativeModule: (name: string) =>
      name === 'FlustFilter' ? filter : actual.requireOptionalNativeModule(name),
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
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: {
    bootCount: () => mockApp.boot,
    elapsedMs: () => mockApp.elapsed,
    setDarkSystemBars: async () => undefined,
  },
}));
jest.mock('@/features/lock/local-auth', () => ({
  authenticateHoweverLate: async () => 'success',
  deviceSecurity: async () => ({ kind: 'none' }),
}));
jest.mock('@/features/lock/privacy-screen', () => ({ protectScreen: () => undefined }));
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

const NOW = Date.UTC(2026, 11, 22, 12);
const CANCEL = 'Cancel the request';
type Phone = ReturnType<typeof createFakeStorage>;
let running = false;

const pass = (ms: number) =>
  act(async () => {
    mockApp.elapsed += ms;
    await jest.advanceTimersByTimeAsync(ms);
  });

const theSwitch = (name: string) => screen.getByRole('switch', { name });

async function press(name: string) {
  const found = screen.getAllByText(name);
  await fireEvent.press(found[found.length - 1] as NonNullable<(typeof found)[0]>);
  await pass(0);
}

async function ask(name: string) {
  await fireEvent.press(theSwitch(name));
  await pass(0);
}

async function open(url: Href) {
  await act(async () => router.push(url));
  await pass(0);
}

// One run of flust, on the filter's screen.
async function launch(phone: Phone) {
  if (running) await screen.unmount();
  running = true;
  mockApp.service = createStorageService(phone.deps, undefined, mockSteps);
  await renderRouter('./src/app');
  await pass(0);
  await open('/filter');
}

async function newPhone(): Promise<Phone> {
  const phone = createFakeStorage();
  await unwrap(await openStorage(phone.deps)).close();
  await seedJourney(phone, journeyOf(NOW));
  return phone;
}

async function openAgain() {
  await act(async () => mockApp.tapReminder('/'));
  await pass(0);
  expect(screen).toHavePathname('/');
  await open('/filter');
}

async function askThenOpenAgain(name: string, ms: number): Promise<Phone> {
  const phone = await newPhone();
  await launch(phone);
  await ask(name);
  await pass(ms);
  await openAgain();
  return phone;
}

async function backToTheFirst() {
  for (const path of ['/', '/filter']) {
    await act(async () => router.back());
    await pass(0);
    expect(screen).toHavePathname(path);
  }
}

const waits = (minutes: number) =>
  expect(screen.getByLabelText(`You can confirm in ${minutes} min.`)).toBeOnTheScreen();

function nothingWaits() {
  expect(screen.queryByText(CANCEL)).toBeNull();
  expect(screen.queryByText('Confirm')).toBeNull();
}

beforeEach(() => {
  Object.assign(mockApp, { filter: ON, marker: false, boot: 4 });
  running = false;
  jest.useFakeTimers({ now: NOW });
  jest.replaceProperty(Platform, 'OS', 'android');
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe.each(['Filter', 'Strict YouTube'])('a request about %s', (name) => {
  it('is cancelled on both screens', async () => {
    await askThenOpenAgain(name, FILTER_WAIT_MS);
    await press(CANCEL);
    nothingWaits();
    await backToTheFirst();
    nothingWaits();
    expect(mockApp.filter).toEqual(ON);
  });

  it('waits 20 minutes again on both when it is asked again after a cancel', async () => {
    await askThenOpenAgain(name, 18 * MS_PER_MINUTE);
    waits(2);
    await press(CANCEL);
    await ask(name);
    waits(20);
    await pass(5 * MS_PER_MINUTE);
    await backToTheFirst();
    waits(15);
    await pass(15 * MS_PER_MINUTE);
    await press('Confirm');
    await press('Turn off');
    expect(theSwitch(name)).not.toBeChecked();
    expect(mockApp.filter).toEqual(name === 'Filter' ? OFF : { ...ON, youtubeStrict: false });
  });

  // The time is saved every ten seconds, which the covered screen must not do with its own.
  it.each([0, 6, 7, 8, 10, 11, 60])(
    'stays cancelled when flust is closed %i seconds later',
    async (seconds) => {
      const phone = await askThenOpenAgain(name, 18 * MS_PER_MINUTE + 3 * MS_PER_SECOND);
      await press(CANCEL);
      await pass(seconds * MS_PER_SECOND);
      await launch(phone);
      nothingWaits();
      expect(theSwitch(name)).toBeChecked();
    },
  );

  it.each([0, 6, 7, 8, 10, 11, 60])(
    'keeps the new wait when flust is closed %i seconds after it was asked again',
    async (seconds) => {
      const phone = await askThenOpenAgain(name, 18 * MS_PER_MINUTE + 3 * MS_PER_SECOND);
      await press(CANCEL);
      await ask(name);
      await pass(seconds * MS_PER_SECOND);
      await launch(phone);
      await pass(FILTER_WAIT_MS - (seconds + 1) * MS_PER_SECOND);
      expect(screen.queryByText('Confirm')).toBeNull();
      await pass(MS_PER_SECOND);
      await press('Confirm');
    },
  );
});

// The first screen goes on showing what was off when it was covered.
describe.each([
  { name: 'Filter', off: OFF },
  { name: 'Strict YouTube', off: { ...ON, youtubeStrict: false } },
])('a request about $name, turned on over a screen that shows it off', ({ name, off }) => {
  async function turnOnOverTheFirst() {
    mockApp.filter = off;
    await launch(await newPhone());
    expect(theSwitch(name)).not.toBeChecked();
    await openAgain();
    await ask(name);
    expect(mockApp.filter).toEqual(ON);
    await ask(name);
  }

  it('waits, and turns it off from the second', async () => {
    await turnOnOverTheFirst();
    waits(20);
    await pass(FILTER_WAIT_MS);
    await press('Confirm');
    await press('Turn off');
    expect(mockApp.filter).toEqual(off);
    await backToTheFirst();
    nothingWaits();
    expect(theSwitch(name)).not.toBeChecked();
  });

  it('waits, and turns it off from the first', async () => {
    await turnOnOverTheFirst();
    await pass(5 * MS_PER_MINUTE);
    waits(15);
    await backToTheFirst();
    waits(15);
    expect(theSwitch(name)).toBeChecked();
    await pass(15 * MS_PER_MINUTE);
    await press('Confirm');
    await press('Turn off');
    expect(mockApp.filter).toEqual(off);
    nothingWaits();
  });

  it('goes once it is off by another way', async () => {
    await turnOnOverTheFirst();
    mockApp.filter = off;
    await pass(5 * MS_PER_SECOND);
    nothingWaits();
    await backToTheFirst();
    nothingWaits();
  });
});

// The request is saved again every ten seconds only: until then, what is saved is from before.
describe('a request confirmed as soon as flust opens after a restart', () => {
  async function restart(upMs: number, dateMovedMs = 0) {
    const phone = await newPhone();
    await launch(phone);
    await ask('Filter');
    await pass(15 * MS_PER_MINUTE);
    await screen.unmount();
    running = false;
    jest.setSystemTime(Date.now() + upMs + dateMovedMs);
    Object.assign(mockApp, { boot: 5, elapsed: upMs });
    await launch(phone);
  }

  it('turns the filter off', async () => {
    await restart(6 * MS_PER_MINUTE);
    await press('Confirm');
    await press('Turn off');
    expect(mockApp.filter).toEqual(OFF);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('gains nothing from a date moved forward, before the restart or after', async () => {
    await restart(2 * MS_PER_MINUTE, 60 * MS_PER_MINUTE);
    waits(3);
    jest.setSystemTime(Date.now() + 60 * MS_PER_MINUTE);
    await pass(3 * MS_PER_MINUTE - MS_PER_SECOND);
    expect(screen.queryByText('Confirm')).toBeNull();
    await pass(MS_PER_SECOND);
    await press('Confirm');
    await press('Turn off');
    expect(mockApp.filter).toEqual(OFF);
  });
});

// As the version before this one wrote it.
it('reads a request saved by an earlier version', async () => {
  const phone = await newPhone();
  const database = await phone.rawDatabase();
  await database.run('INSERT INTO setting (key, value) VALUES (?, ?)', [
    'filter-request',
    `{"kind":"filter","leftMs":660000,"wall":${NOW},"elapsed":${mockApp.elapsed},"boot":4}`,
  ]);
  await database.close();
  await launch(phone);
  waits(1);
  await pass(MS_PER_MINUTE);
  await press('Confirm');
  await press('Turn off');
  expect(mockApp.filter).toEqual(OFF);
});

// A new full wait takes the place of the one about Strict YouTube, on the covered screen too.
it('is one request, whichever screen asks for the filter', async () => {
  await askThenOpenAgain('Strict YouTube', 18 * MS_PER_MINUTE);
  await ask('Filter');
  waits(20);
  await pass(2 * MS_PER_MINUTE);
  await backToTheFirst();
  expect(screen.queryByText('Confirm')).toBeNull();
  waits(18);
  expect(mockApp.filter).toEqual(ON);
});
