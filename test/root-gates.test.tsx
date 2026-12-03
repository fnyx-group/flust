import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import RootLayout from '@/app/_layout';
import type { StorageService } from '@/data/storage-service';
import { STEP_LIMIT_MS } from '@/lib/erase-steps';

import { createFakeStorage } from './fakes/fake-storage';

// The real gates of the root layout, in their real order, over a fake phone. Only what is below
// StorageGate is replaced.

type MockPhone = {
  events: string[];
  marker: boolean | Error | 'never';
  removeKey: () => Promise<void>;
  closeStorage: (() => Promise<void>) | null;
  service: StorageService | null;
};
type MockClosable = Parameters<StorageService['reset']>[0];

const mockPhone: MockPhone = {
  events: [],
  marker: false,
  removeKey: async () => undefined,
  closeStorage: null,
  service: null,
};

jest.mock('@/data/native', () => ({
  storageService: {
    open: () => {
      mockPhone.events.push('open');
      return mockPhone.service?.open();
    },
    reset: (storage: MockClosable) => {
      mockPhone.events.push('reset');
      const close = mockPhone.closeStorage;
      const held = storage === null || close === null ? storage : { close };
      return mockPhone.service?.reset(held);
    },
  },
  eraseMarker: {
    exists: async () => {
      mockPhone.events.push('marker');
      if (mockPhone.marker === 'never') return new Promise(() => undefined);
      if (mockPhone.marker instanceof Error) throw mockPhone.marker;
      return mockPhone.marker;
    },
    write: async () => void (mockPhone.marker = true),
    remove: async () => void (mockPhone.marker = false),
  },
  errorLog: {
    record: async () => undefined,
    entries: async () => [],
    clear: async () => ({ ok: true, value: undefined }),
    pause: () => () => undefined,
  },
  launchGuard: {
    begin: async () => {
      mockPhone.events.push('count');
      return 'normal';
    },
    finish: async () => true,
  },
  cipherLibrary: () => null,
}));
jest.mock('@/features/reminders/notifier', () => ({
  notifier: { replace: async () => undefined, clearDelivered: async () => undefined },
}));
jest.mock('@expo-google-fonts/barlow-condensed/500Medium', () => ({}));
jest.mock('@expo-google-fonts/barlow-condensed/600SemiBold', () => ({}));
jest.mock('@expo-google-fonts/manrope/400Regular', () => ({}));
jest.mock('@expo-google-fonts/manrope/500Medium', () => ({}));
jest.mock('@expo-google-fonts/manrope/600SemiBold', () => ({}));
jest.mock('@expo-google-fonts/manrope/700Bold', () => ({}));
jest.mock('@expo-google-fonts/manrope/800ExtraBold', () => ({}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hideAsync: jest.fn(async () => undefined),
}));
jest.mock('@/features/lock/lock-gate', () => ({
  LockGate: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/features/lock/local-auth', () => ({
  authenticate: jest.fn(),
  deviceSecurity: jest.fn(),
}));
jest.mock('@/features/session/session-gate', () => ({
  SessionGate: () => {
    const { useEraseAll } = jest.requireActual<typeof import('@/features/storage/storage-context')>(
      '@/features/storage/storage-context',
    );
    const { Text: MockText } = jest.requireActual<typeof import('react-native')>('react-native');
    return <MockText onPress={useEraseAll()}>App open</MockText>;
  },
}));

const { createStorageService } =
  jest.requireActual<typeof import('@/data/storage-service')>('@/data/storage-service');

function newPhone() {
  const fake = createFakeStorage();
  Object.assign(mockPhone, {
    events: [],
    marker: false,
    removeKey: () => fake.keyStore.remove(),
    closeStorage: null,
    service: createStorageService({
      ...fake.deps,
      keyStore: {
        get: () => fake.keyStore.get(),
        set: (value) => fake.keyStore.set(value),
        remove: () => mockPhone.removeKey(),
      },
    }),
  });
  return fake;
}

// expo-router gives the safe area in the app.
const root = (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 400, height: 800 },
      insets: { top: 0, right: 0, bottom: 0, left: 0 },
    }}
  >
    <RootLayout />
  </SafeAreaProvider>
);

const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(SplashScreen.hideAsync).mockClear();
});
afterEach(() => jest.useRealTimers());

it('looks for the marker, then counts the launch, then opens the database', async () => {
  newPhone();
  await render(root);
  await pass(0);

  expect(screen.getByText('App open')).toBeOnTheScreen();
  expect(mockPhone.events).toEqual(['marker', 'count', 'open']);
});

it('finishes an erase before it counts the launch or opens the database', async () => {
  newPhone();
  mockPhone.marker = true;
  await render(root);
  await pass(0);

  expect(screen.getByText('App open')).toBeOnTheScreen();
  expect(mockPhone.events).toEqual(['marker', 'reset', 'count', 'open']);
  expect(mockPhone.marker).toBe(false);
});

it('opens nothing when the marker cannot be read, and safe mode is within reach', async () => {
  newPhone();
  mockPhone.marker = new Error('storage unavailable');
  await render(root);
  await pass(0);
  expect(SplashScreen.hideAsync).toHaveBeenCalled();

  await fireEvent.press(screen.getByText('Open safe mode'));
  expect(screen.getByText('Safe mode')).toBeOnTheScreen();
  expect(mockPhone.events).toEqual(['marker']);

  mockPhone.marker = false;
  await fireEvent.press(screen.getByText('Try again'));
  await pass(0);
  expect(screen.getByText('App open')).toBeOnTheScreen();
});

it('shows an answer when reading the marker never ends', async () => {
  newPhone();
  mockPhone.marker = 'never';
  await render(root);
  await pass(STEP_LIMIT_MS);

  expect(SplashScreen.hideAsync).toHaveBeenCalled();
  expect(screen.getByText('Open safe mode')).toBeOnTheScreen();
  expect(mockPhone.events).toEqual(['marker']);
});

it('shows a long erase after a delay, then offers safe mode, which opens nothing', async () => {
  newPhone();
  mockPhone.marker = true;
  mockPhone.removeKey = () => new Promise(() => undefined);
  await render(root);
  await pass(0);
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();

  await pass(2000);
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
  expect(screen.getByText('Erasing')).toBeOnTheScreen();

  await pass(STEP_LIMIT_MS);
  await fireEvent.press(screen.getByText('Open safe mode'));
  expect(screen.getByText('Safe mode')).toBeOnTheScreen();
  expect(mockPhone.events).not.toContain('count');
  expect(mockPhone.events).not.toContain('open');
});

// Android recreates the activity in the same process (docs/decisions/0048-router-per-root.md).
it('never lets an erase held up in the first root delete the data of the second', async () => {
  const fake = newPhone();
  let release: () => void = () => undefined;
  mockPhone.closeStorage = () => new Promise<void>((resolve) => void (release = resolve));
  const first = await render(root);
  await pass(0);
  await fireEvent.press(first.getByText('App open'));
  await pass(0);

  const second = await render(root);
  await pass(0);
  expect(second.queryByText('App open')).toBeNull();
  await first.unmount();
  await pass(STEP_LIMIT_MS);
  expect(second.getByText('App open')).toBeOnTheScreen();
  expect(mockPhone.events.filter((event) => event === 'reset')).toHaveLength(1);
  const { value: key } = fake.keyStore;
  expect(key).not.toBeNull();

  release();
  await pass(STEP_LIMIT_MS);
  expect(fake.keyStore.value).toBe(key);
  expect(fake.disk.stored.size).toBe(1);
  expect(mockPhone.marker).toBe(false);
});
