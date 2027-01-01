import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AppState, Platform } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import { DATABASE_NAME } from '@/data/storage-deps';
import { createStorageService, type StorageService } from '@/data/storage-service';
import { createEraseSteps } from '@/lib/erase-steps';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';
import { seedJourney } from './seed';

// The check of a backup from "Your data", over the whole app: its real routes, gates and database. It
// must leave the data and the open storage as they were (docs/decisions/0054-encrypted-backup.md).

const mockSteps = createEraseSteps();
const mockApp: { service: StorageService | null; backup: Uint8Array; opened: Uint8Array | null } = {
  service: null,
  backup: new Uint8Array(),
  opened: null,
};
const mockCommit = jest.fn();

jest.mock('@/data/native', () => ({
  storageService: {
    open: () => mockApp.service?.open(),
    reset: (storage: Storage | null) => mockApp.service?.reset(storage),
    checkBackup: (storage: Storage, plain: Uint8Array) =>
      mockApp.service?.checkBackup(storage, plain),
    prepareRestore: () => mockCommit(),
    commitRestore: () => mockCommit(),
  },
  eraseMarker: {
    exists: async () => false,
    write: async () => undefined,
    remove: async () => undefined,
  },
  eraseFilter: async () => undefined,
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
// The encryption has its own tests: here the file is the content.
jest.mock('@/data/native/backup-native', () => ({
  backupNative: {
    pickBackup: async () => mockApp.backup,
    open: async () => (mockApp.opened = mockApp.backup.slice()),
  },
}));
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

const NOW = Date.UTC(2026, 11, 31, 12);
const MADE_AT = Date.UTC(2026, 11, 12, 12);

const pass = () => act(async () => jest.advanceTimersByTimeAsync(1_000));
async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await pass();
}

// The content of a backup made on another phone.
async function backupOf(start: number): Promise<Uint8Array> {
  const other = createFakeStorage();
  const storage = unwrap(await openStorage(other.deps));
  await seedJourney(other, journeyOf(start));
  const plain = unwrap(await storage.backup.snapshot(MADE_AT));
  await storage.close();
  return plain;
}

async function checkFromTheSettings() {
  const phone = createFakeStorage();
  await unwrap(await openStorage(phone.deps)).close();
  await seedJourney(phone, journeyOf(NOW));
  mockApp.service = createStorageService(phone.deps, undefined, mockSteps);
  await renderRouter('./src/app');
  await pass();
  await act(async () => router.push('/data'));
  await pass();
  await press('Check a backup');
  const before = new Map(phone.disk.stored);
  const open = phone.disk.openConnections();
  await press('Choose the file');
  await fireEvent.changeText(screen.getByLabelText('Passphrase'), 'correct horse battery');
  await press('Check');
  return {
    expectUntouched() {
      expect([...phone.disk.stored.keys()]).toEqual([DATABASE_NAME]);
      expect(phone.disk.stored).toEqual(before);
      expect(phone.disk.openConnections()).toBe(open);
      expect(mockCommit).not.toHaveBeenCalled();
      expect(mockApp.opened?.every((byte) => byte === 0)).toBe(true);
    },
  };
}

beforeEach(() => {
  mockApp.opened = null;
  mockCommit.mockClear();
  jest.useFakeTimers({ now: NOW });
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => undefined });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('finds a good backup, and leaves the data and the app as they were', async () => {
  mockApp.backup = await backupOf(Date.UTC(2026, 10, 1));
  const { expectUntouched } = await checkFromTheSettings();

  expect(screen.getByRole('header', { name: 'Backup checked' })).toBeOnTheScreen();
  expect(screen.getByText('It was made on Saturday, December 12, 2026.')).toBeOnTheScreen();
  expectUntouched();

  await press('Done');
  expect(screen).toHavePathname('/data');
});

it('refuses a backup without a journey, and leaves the data as it was', async () => {
  const empty = createFakeStorage();
  const storage = unwrap(await openStorage(empty.deps));
  mockApp.backup = unwrap(await storage.backup.snapshot(MADE_AT));
  await storage.close();
  const { expectUntouched } = await checkFromTheSettings();

  expect(screen.getByRole('alert')).toHaveTextContent(
    "The backup opens, but flust can't restore it.",
  );
  expectUntouched();
});
