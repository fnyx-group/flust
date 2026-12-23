import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import RootLayout from '@/app/_layout';
import type { StorageService } from '@/data/storage-service';
import { deviceSecurity, type DeviceSecurity } from '@/features/lock/local-auth';
import { createEraseSteps, STEP_LIMIT_MS, type EraseSteps } from '@/lib/erase-steps';

import { createFakeStorage } from './fakes/fake-storage';

// The real gates of the root layout, in their real order, over a fake phone. Only what is below
// StorageGate is replaced.

type MockPhone = {
  events: string[];
  marker: boolean | Error | 'never';
  writeMarker: (() => Promise<void>) | null;
  launchMode: 'normal' | 'safe-mode';
  steps: EraseSteps;
  removeKey: () => Promise<void>;
  // What the iPhone's module does to Apple's store.
  turnFilterOff: () => Promise<void>;
  // New for each phone: flust makes the calls to one module wait for each other.
  module: { turnOff: () => Promise<void> } | null;
  closeStorage: (() => Promise<void>) | null;
  service: StorageService | null;
};
type MockClosable = Parameters<StorageService['reset']>[0];

const mockPhone: MockPhone = {
  events: [],
  marker: false,
  writeMarker: null,
  launchMode: 'normal',
  steps: createEraseSteps(),
  removeKey: async () => undefined,
  turnFilterOff: async () => undefined,
  module: null,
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
    write: async () => {
      await mockPhone.writeMarker?.();
      mockPhone.marker = true;
    },
    remove: async () => void (mockPhone.marker = false),
  },
  // The real one, down to the native module.
  eraseFilter: () =>
    jest
      .requireActual<typeof import('@/data/native/screen-time-filter')>(
        '@/data/native/screen-time-filter',
      )
      .eraseFilter(),
  // The steps of the test that runs: one that never settles must not hold up the next test.
  eraseSteps: {
    run: (step: () => Promise<unknown>) => mockPhone.steps.run(step),
    unfinished: () => mockPhone.steps.unfinished(),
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
      return mockPhone.launchMode;
    },
    finish: async () => true,
  },
  cipherLibrary: () => null,
}));
jest.mock('expo', () => {
  const actual = jest.requireActual<typeof import('expo')>('expo');
  return {
    ...actual,
    requireOptionalNativeModule: (name: string) =>
      name === 'FlustFilter' ? mockPhone.module : actual.requireOptionalNativeModule(name),
  };
});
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
  const steps = createEraseSteps();
  const storageDeps = {
    ...fake.deps,
    keyStore: {
      get: () => fake.keyStore.get(),
      set: (value: string) => fake.keyStore.set(value),
      remove: () => mockPhone.removeKey(),
    },
  };
  Object.assign(mockPhone, {
    events: [],
    marker: false,
    writeMarker: null,
    launchMode: 'normal',
    steps,
    removeKey: () => fake.keyStore.remove(),
    turnFilterOff: async () => undefined,
    module: {
      turnOff: () => {
        mockPhone.events.push('filter');
        return mockPhone.turnFilterOff();
      },
    },
    closeStorage: null,
    service: createStorageService(storageDeps, undefined, steps),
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
  expect(mockPhone.events).toEqual(['marker', 'reset', 'filter', 'count', 'open']);
  expect(mockPhone.marker).toBe(false);
});

const FILTER_LEFT = "flust could not turn off Apple's filter. It may still be on.";
const refuse = () => Promise.reject(new Error('not-cleared'));

async function eraseEverything() {
  const buttons = screen.getAllByText('Erase everything');
  await fireEvent.press(buttons[buttons.length - 1] as NonNullable<(typeof buttons)[0]>);
}

describe("an erase that leaves only Apple's filter", () => {
  async function launchThatFinishesIt() {
    newPhone();
    mockPhone.marker = true;
    mockPhone.turnFilterOff = refuse;
    await render(root);
    await pass(0);
  }

  it('says so at the end of a launch that finishes it, then opens as new', async () => {
    await launchThatFinishesIt();
    expect(screen.getByText(FILTER_LEFT)).toBeOnTheScreen();
    expect(screen.getByText(/open Settings, then Screen Time/)).toBeOnTheScreen();
    expect(SplashScreen.hideAsync).toHaveBeenCalled();
    expect(mockPhone.marker).toBe(false);
    expect(mockPhone.events).not.toContain('open');

    await fireEvent.press(screen.getByText('Continue'));
    await pass(0);
    expect(screen.getByText('App open')).toBeOnTheScreen();
    expect(mockPhone.events.filter((event) => event === 'open')).toHaveLength(1);
  });

  it('tries again without erasing again, then opens', async () => {
    await launchThatFinishesIt();
    mockPhone.events.length = 0;
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(mockPhone.events).toEqual(['filter']);
    expect(screen.getByText('flust still could not turn it off.')).toBeOnTheScreen();

    mockPhone.turnFilterOff = async () => undefined;
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(mockPhone.events).toEqual(['filter', 'filter', 'open']);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it('opens as new at the next launch when flust is killed on that screen', async () => {
    await launchThatFinishesIt();
    await screen.unmount();
    mockPhone.events.length = 0;
    await render(root);
    await pass(0);
    expect(mockPhone.events).toEqual(['marker', 'count', 'open']);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it('says so after an erase from the app, and once only', async () => {
    newPhone();
    mockPhone.turnFilterOff = refuse;
    await render(root);
    await pass(0);
    await fireEvent.press(screen.getByText('App open'));
    await pass(0);
    expect(screen.getByText(FILTER_LEFT)).toBeOnTheScreen();
    expect(mockPhone.marker).toBe(false);

    await fireEvent.press(screen.getByText('Continue'));
    await pass(0);
    expect(screen.getByText('App open')).toBeOnTheScreen();
    expect(screen.queryByText(FILTER_LEFT)).toBeNull();
  });

  it('says so after an erase from safe mode', async () => {
    newPhone();
    mockPhone.launchMode = 'safe-mode';
    mockPhone.turnFilterOff = refuse;
    await render(root);
    await pass(0);
    await fireEvent.press(screen.getByText('Erase everything'));
    expect(screen.getByText('If the filter is on, it is turned off too.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Erase my data'));
    expect(
      screen.getByText('This is permanent. If the filter is on, it is turned off too.'),
    ).toBeOnTheScreen();
    await eraseEverything();
    await pass(0);
    expect(screen.getByText(FILTER_LEFT)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Continue'));
    await pass(0);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });
});

// The key of the database is gone: its data can never be read again, and the person starts over.
describe('erasing data that cannot be read', () => {
  afterEach(() => jest.restoreAllMocks());

  async function startOver(turnFilterOff: () => Promise<void> = async () => undefined) {
    const fake = newPhone();
    mockPhone.turnFilterOff = turnFilterOff;
    const opened = await mockPhone.service?.open();
    if (opened?.ok !== true) throw new Error('Expected open storage');
    await opened.value.close();
    await fake.keyStore.remove();
    await render(root);
    await pass(0);
    mockPhone.events.length = 0;
    await fireEvent.press(screen.getByText('Erase and start over'));
    await fireEvent.press(screen.getByText('Erase everything'));
    await pass(0);
  }

  it("clears Apple's store on an iPhone, after the data and before the app opens", async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await startOver();

    expect(mockPhone.events).toEqual(['reset', 'filter', 'open']);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it.each([
    ['fails', () => Promise.reject(new Error('not-cleared'))],
    ['never answers', () => new Promise<void>(() => undefined)],
  ])('says that the filter is left when clearing the store %s', async (_how, turnFilterOff) => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await startOver(turnFilterOff);
    await pass(STEP_LIMIT_MS);

    expect(mockPhone.events).toEqual(['reset', 'filter']);
    expect(screen.getByText(FILTER_LEFT)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Continue'));
    await pass(0);
    expect(mockPhone.events).toEqual(['reset', 'filter', 'open']);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it('says that the filter goes too on an iPhone, and nothing of it on Android', async () => {
    const LINE = 'If the filter is on, it is turned off too.';
    for (const [os, shown] of [
      ['ios', 1],
      ['android', 0],
    ] as const) {
      jest.replaceProperty(Platform, 'OS', os);
      const fake = newPhone();
      const opened = await mockPhone.service?.open();
      if (opened?.ok !== true) throw new Error('Expected open storage');
      await opened.value.close();
      await fake.keyStore.remove();
      const { unmount } = await render(root);
      await pass(0);
      await fireEvent.press(screen.getByText('Erase and start over'));
      expect(screen.queryAllByText(LINE)).toHaveLength(shown);
      await unmount();
    }
  });

  // No marker is written here: the next launch opens the new database and finds the filter.
  it('opens as new when flust is killed before the store is cleared', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await startOver(() => new Promise<void>(() => undefined));
    await screen.unmount();
    mockPhone.events.length = 0;
    await render(root);
    await pass(0);
    expect(mockPhone.events).toEqual(['marker', 'count', 'open']);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it('leaves the filter alone on Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await startOver();

    expect(mockPhone.events).toEqual(['reset', 'open']);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });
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

const UNFINISHED = 'Erasing did not finish. Some data may still be here.';
const UNCHECKED = 'flust could not check for an unfinished erase. Your data was not opened.';

// A launch that finds an erase cut short, and cannot finish it.
async function launchOnAStuckErase() {
  newPhone();
  mockPhone.marker = true;
  mockPhone.removeKey = () => Promise.reject(new Error('keystore unavailable'));
  await render(root);
  await pass(0);
}

// A launch where the marker can be read by no one yet, with safe mode open.
async function openSafeModeUnchecked() {
  newPhone();
  mockPhone.marker = new Error('storage unavailable');
  await render(root);
  await pass(0);
  await fireEvent.press(screen.getByText('Open safe mode'));
}

it('tries to finish the erase again from safe mode, and opens nothing while it fails', async () => {
  await launchOnAStuckErase();
  await fireEvent.press(screen.getByText('Open safe mode'));
  mockPhone.events.length = 0;
  await fireEvent.press(screen.getByText('Try again'));
  await pass(0);

  expect(mockPhone.events).toEqual(['marker', 'reset']);
  expect(screen.getByText('Erasing did not finish')).toBeOnTheScreen();
  expect(screen.queryByText('App open')).toBeNull();
  expect(mockPhone.marker).toBe(true);
});

it('says in safe mode that the erase did not finish', async () => {
  await launchOnAStuckErase();
  await fireEvent.press(screen.getByText('Open safe mode'));
  expect(screen.getByText(UNFINISHED)).toBeOnTheScreen();
});

it('says in safe mode that the erase could not be looked for', async () => {
  await openSafeModeUnchecked();
  expect(screen.getByText(UNCHECKED)).toBeOnTheScreen();
});

describe('a check that is slow', () => {
  it('does not close safe mode, opened while it ran', async () => {
    newPhone();
    mockPhone.marker = 'never';
    await render(root);
    await pass(STEP_LIMIT_MS);
    await fireEvent.press(screen.getByText('Try again'));
    await fireEvent.press(screen.getByText('Open safe mode'));
    await pass(STEP_LIMIT_MS);
    expect(screen.getByText('Safe mode')).toBeOnTheScreen();
  });

  it('does not close the app that a newer one opened', async () => {
    await openSafeModeUnchecked();
    const retry = screen.getByText('Try again');
    mockPhone.marker = 'never';
    await fireEvent.press(retry);
    mockPhone.marker = false;
    await fireEvent.press(retry);
    await pass(0);
    expect(screen.getByText('App open')).toBeOnTheScreen();

    await pass(STEP_LIMIT_MS);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it('does not close the error report, opened while it ran', async () => {
    jest.mocked(deviceSecurity).mockResolvedValue({ kind: 'none' });
    await openSafeModeUnchecked();
    mockPhone.marker = 'never';
    await fireEvent.press(screen.getByText('Try again'));
    await fireEvent.press(screen.getByText('See the error report'));
    await pass(0);
    expect(screen.getByText('Error report')).toBeOnTheScreen();

    await pass(STEP_LIMIT_MS);
    expect(screen.getByText('Error report')).toBeOnTheScreen();
  });

  it("does not open the app under the phone's own check", async () => {
    let answer: (security: DeviceSecurity) => void = () => undefined;
    jest.mocked(deviceSecurity).mockReturnValue(new Promise((resolve) => void (answer = resolve)));
    await openSafeModeUnchecked();
    mockPhone.marker = false;
    const [retry, report] = [
      screen.getByText('Try again'),
      screen.getByText('See the error report'),
    ];
    await act(async () => {
      await Promise.all([fireEvent.press(retry), fireEvent.press(report)]);
    });
    await pass(0);
    expect(screen.queryByText('App open')).toBeNull();

    answer({ kind: 'none' });
    await pass(0);
    expect(screen.getByText('Error report')).toBeOnTheScreen();
  });

  it('does not close the erase screen, opened while it ran', async () => {
    await openSafeModeUnchecked();
    mockPhone.marker = 'never';
    await fireEvent.press(screen.getByText('Try again'));
    await fireEvent.press(screen.getByText('Erase everything'));
    await pass(STEP_LIMIT_MS);
    expect(screen.getByText('Erase my data')).toBeOnTheScreen();
  });
});

describe('an erase that fails in safe mode', () => {
  async function eraseAndFail() {
    await fireEvent.press(screen.getByText('Erase everything'));
    await fireEvent.press(screen.getByText('Erase my data'));
    await eraseEverything();
    await pass(0);
    expect(screen.getByText('Erasing did not finish')).toBeOnTheScreen();
  }

  async function expectSafeModeThatOpensNothing() {
    await fireEvent.press(screen.getByText('Open safe mode'));
    expect(screen.getByText('See the error report')).toBeOnTheScreen();
    expect(screen.getByText(UNFINISHED)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(screen.queryByText('App open')).toBeNull();
    expect(mockPhone.events).not.toContain('open');

    mockPhone.removeKey = async () => undefined;
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(screen.getByText('App open')).toBeOnTheScreen();
    expect(mockPhone.marker).toBe(false);
  }

  it('leads back to the choices, after launches that never reached a screen', async () => {
    newPhone();
    mockPhone.launchMode = 'safe-mode';
    mockPhone.removeKey = () => Promise.reject(new Error('keystore unavailable'));
    await render(root);
    await pass(0);
    await eraseAndFail();
    mockPhone.launchMode = 'normal';
    await expectSafeModeThatOpensNothing();
  });

  it('leads back to the choices, after an erase that could not be looked for', async () => {
    await openSafeModeUnchecked();
    mockPhone.marker = false;
    mockPhone.removeKey = () => Promise.reject(new Error('keystore unavailable'));
    await eraseAndFail();
    await expectSafeModeThatOpensNothing();
  });
});

// The marker is written late, over an app that Android mounts again meanwhile.
describe('a marker that is still being written', () => {
  // An erase that failed for that reason, in a root that is then gone.
  async function eraseInARootThatGoes() {
    newPhone();
    // The erase tries the write twice.
    const writes: (() => void)[] = [];
    mockPhone.writeMarker = () => new Promise<void>((resolve) => void writes.push(resolve));
    const first = await render(root);
    await pass(0);
    await fireEvent.press(first.getByText('App open'));
    return { first, written: () => writes.forEach((write) => write()) };
  }

  async function expectNothingOpensBefore(written: () => void) {
    mockPhone.events.length = 0;
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(screen.queryByText('App open')).toBeNull();
    expect(mockPhone.events).not.toContain('open');

    mockPhone.writeMarker = null;
    written();
    await pass(0);
    mockPhone.events.length = 0;
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(mockPhone.events).toEqual(['marker', 'reset', 'filter', 'count', 'open']);
    expect(screen.getByText('App open')).toBeOnTheScreen();
    expect(mockPhone.marker).toBe(false);
  }

  it('keeps the next root closed, which then finishes the erase', async () => {
    const { first, written } = await eraseInARootThatGoes();
    await pass(2 * STEP_LIMIT_MS);
    expect(screen.getByText('Erasing did not finish')).toBeOnTheScreen();
    await first.unmount();
    mockPhone.events.length = 0;
    await render(root);
    await pass(0);
    expect(screen.queryByText('App open')).toBeNull();
    expect(mockPhone.events).toEqual(['marker']);
    await expectNothingOpensBefore(written);
  });

  it('keeps the next root closed through safe mode too', async () => {
    const { first, written } = await eraseInARootThatGoes();
    await pass(0);
    await render(root);
    await pass(0);
    await first.unmount();
    await pass(2 * STEP_LIMIT_MS);
    await fireEvent.press(screen.getByText('Open safe mode'));
    await expectNothingOpensBefore(written);
  });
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
