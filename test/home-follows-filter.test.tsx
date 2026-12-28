import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AppState, Platform } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import { createStorageService, type StorageService } from '@/data/storage-service';
import { createEraseSteps } from '@/lib/erase-steps';

import { unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';

// Home follows the filter from the moment it shows, whatever put it in front: the end of the
// onboarding, a backup or a new start after an erase. The real app, over an Android phone where
// another VPN takes the place of the filter while flust is in the background.

const ON = {
  available: true,
  consent: true,
  running: true,
  enabled: true,
  stopReason: null as string | null,
  youtubeStrict: false,
  strictPrivateDns: false,
  otherVpn: false,
  silence: null,
  alwaysOn: null,
  lockdown: null,
  pausedIfUnused: null,
};
const OFF = { ...ON, consent: false, running: false, enabled: false };

const mockSteps = createEraseSteps();
const mockApp: {
  service: StorageService | null;
  filter: typeof ON;
  marker: boolean;
  backup: Uint8Array | null;
} = { service: null, filter: OFF, marker: false, backup: null };
const mockStart = async () => {
  mockApp.filter = ON;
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
jest.mock('@/data/native/backup-native', () => ({
  // The phone's file and its encryption are not what these journeys are about.
  backupNative: {
    pickBackup: async () => mockApp.backup,
    open: async () => mockApp.backup?.slice(),
  },
}));
jest.mock('expo', () => {
  const actual = jest.requireActual<typeof import('expo')>('expo');
  const filter = {
    getStatus: () => mockApp.filter,
    takePlace: async () => true,
    requestConsent: async () => true,
    start: () => mockStart(),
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
    onTap: () => () => undefined,
  },
}));
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => 3_600_000, setDarkSystemBars: async () => undefined },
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
type Phone = ReturnType<typeof createFakeStorage>;
let listeners: ((state: string) => void)[] = [];

const pass = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await pass(1_000);
}

async function open(url: Href) {
  await act(async () => router.push(url));
  await pass(1_000);
}

async function launch(): Promise<Phone> {
  const phone = createFakeStorage();
  mockApp.service = createStorageService(phone.deps, undefined, mockSteps);
  await renderRouter('./src/app');
  await pass(1_000);
  return phone;
}

// Every step of the onboarding, with the filter turned on.
async function onboard() {
  await press('Start');
  for (let step = 0; step < 3; step += 1) await press('Continue');
  await press('Accept and turn on');
  await press('Continue');
  await press('Start');
}

async function backUp(phone: Phone) {
  const storage = unwrap(await openStorage(phone.deps));
  mockApp.backup = unwrap(await storage.backup.snapshot(NOW));
  await storage.close();
}

async function restore(confirm: boolean) {
  await open('/restore');
  await press('Choose the file');
  await fireEvent.changeText(screen.getByLabelText('Passphrase'), 'correct horse battery');
  await press('Restore');
  if (confirm) await press('Replace');
}

async function eraseAll() {
  await open('/erase');
  await press('Erase your data');
  await press('Erase everything');
}

const become = (state: string) =>
  act(async () => [...listeners].forEach((listener) => listener(state)));

async function expectHomeToFollow() {
  expect(screen).toHavePathname('/');
  expect(screen.getByText('Filter active')).toBeOnTheScreen();
  await become('background');
  mockApp.filter = { ...ON, running: false, otherVpn: true, stopReason: 'revoked' };
  await become('active');
  await pass(0);
  expect(screen.getByText('Filter inactive')).toBeOnTheScreen();
  expect(screen.queryByText('Filter active')).toBeNull();
}

beforeEach(() => {
  Object.assign(mockApp, { filter: OFF, marker: false, backup: null });
  listeners = [];
  jest.useFakeTimers({ now: NOW });
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener as (state: string) => void);
    return { remove: () => void (listeners = listeners.filter((one) => one !== listener)) };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('follows the filter once the onboarding ends', async () => {
  await launch();
  await onboard();
  await expectHomeToFollow();
});

it('follows the filter after an erase and a new onboarding', async () => {
  await launch();
  await onboard();
  await eraseAll();
  expect(screen).toHavePathname('/onboarding');
  await onboard();
  await expectHomeToFollow();
});

it('follows the filter after a restore from the settings', async () => {
  const phone = await launch();
  await onboard();
  await backUp(phone);
  await restore(true);
  await expectHomeToFollow();
});

it('follows the filter after a restore from the welcome screen', async () => {
  const phone = await launch();
  await onboard();
  await backUp(phone);
  await eraseAll();
  await restore(false);
  mockApp.filter = ON;
  await become('active');
  await pass(0);
  await expectHomeToFollow();
});
