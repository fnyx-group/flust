import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import {
  AccessibilityInfo,
  AppState,
  Platform,
  StyleSheet,
  type AppStateStatus,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import RootLayout from '@/app/_layout';
import type { StorageService } from '@/data/storage-service';
import { err } from '@/domain/result';
import { authenticate, deviceSecurity, type DeviceSecurity } from '@/features/lock/local-auth';
import { createEraseSteps, STEP_LIMIT_MS, type EraseSteps } from '@/lib/erase-steps';
import { DELIBERATE_MS } from '@/ui/use-deliberate';

import { createFakeStorage } from './fakes/fake-storage';

// The real gates of the root layout, in their real order, over a fake phone. Only what is below
// StorageGate is replaced.

type MockPhone = {
  events: string[];
  // Everything an erase does outside the database, with the marker around it, in order.
  erase: string[];
  marker: boolean | Error | 'never';
  writeMarker: (() => Promise<void>) | null;
  launchMode: 'normal' | 'safe-mode';
  steps: EraseSteps;
  removeKey: () => Promise<void>;
  // What the iPhone's module does to Apple's store.
  turnFilterOff: () => Promise<void>;
  // New for each phone: flust makes the calls to one module wait for each other.
  module: Record<'turnOff' | 'clearBlocks' | 'releaseApps', () => Promise<void>> | null;
  closeStorage: (() => Promise<void>) | null;
  service: StorageService | null;
};
type MockClosable = Parameters<StorageService['reset']>[0];

const mockPhone: MockPhone = {
  events: [],
  erase: [],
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
      mockPhone.erase.push('data');
      const close = mockPhone.closeStorage;
      const held = storage === null || close === null ? storage : { close };
      return mockPhone.service?.reset(held);
    },
    // A restore whose database cannot be moved: storage is closed, and the data in use stays.
    prepareRestore: async () => ({ ok: true, value: undefined }),
    commitRestore: async (storage: MockClosable) => {
      await storage?.close();
      return { ok: false, error: 'storage-failed' };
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
      mockPhone.erase.push('marker written');
      mockPhone.marker = true;
    },
    remove: async () => {
      mockPhone.erase.push('marker removed');
      mockPhone.marker = false;
    },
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
    clear: async () => {
      mockPhone.erase.push('error log');
      return { ok: true, value: undefined };
    },
    pause: () => () => undefined,
  },
  launchGuard: {
    begin: async () => {
      mockPhone.events.push('count');
      return mockPhone.launchMode;
    },
    finish: async () => {
      mockPhone.erase.push('launch counter');
      return true;
    },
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
  notifier: {
    replace: async () => void mockPhone.erase.push('planned reminders'),
    clearDelivered: async () => void mockPhone.erase.push('shown reminders'),
  },
}));
jest.mock('@expo-google-fonts/inter-tight/400Regular', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/500Medium', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/600SemiBold', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/700Bold', () => ({}));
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
    const { useEraseAll, useRestore } = jest.requireActual<
      typeof import('@/features/storage/storage-context')
    >('@/features/storage/storage-context');
    const { Text: MockText } = jest.requireActual<typeof import('react-native')>('react-native');
    const restore = useRestore();
    return (
      <>
        <MockText onPress={useEraseAll()}>App open</MockText>
        <MockText onPress={() => void restore(new Uint8Array())}>Restore</MockText>
      </>
    );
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
    erase: [],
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
      clearBlocks: async () => undefined,
      releaseApps: async () => undefined,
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

const FILTER_LEFT =
  "flust couldn't remove everything from Screen Time. Apple's filter, app blocking or the setting that keeps apps from being deleted may still be on.";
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
    expect(screen.getByText("flust still couldn't remove everything.")).toBeOnTheScreen();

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
    await pass(DELIBERATE_MS);
    await fireEvent.press(screen.getByText('Erase everything'));
    expect(
      screen.getByText(
        'If the filter, app blocking or the setting that keeps apps from being deleted is on, it is turned off too.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Erase your data'));
    expect(
      screen.getByText(
        'Everything flust holds will be deleted. This is permanent. If the filter, app blocking or the setting that keeps apps from being deleted is on, it is turned off too.',
      ),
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
    mockPhone.erase.length = 0;
    await pass(DELIBERATE_MS);
    await fireEvent.press(screen.getByText('Erase and start over'));
    await pass(DELIBERATE_MS);
    await fireEvent.press(screen.getByText('Erase everything'));
    await pass(0);
  }

  // The screen says that everything flust holds is deleted: the reminders planned, the error log and
  // the launch counter used to stay.
  it('erases what the settings erase, between the marker and its removal', async () => {
    await startOver();

    expect(mockPhone.erase.slice(0, 9)).toEqual([
      'marker written',
      'planned reminders',
      'shown reminders',
      'data',
      'planned reminders',
      'shown reminders',
      'error log',
      'launch counter',
      'marker removed',
    ]);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  async function startOverWith(removeKey: () => Promise<void>) {
    const phone = newPhone();
    const opened = await mockPhone.service?.open();
    if (opened?.ok !== true) throw new Error('Expected open storage');
    await opened.value.close();
    await phone.keyStore.remove();
    mockPhone.removeKey = removeKey;
    await render(root);
    await pass(DELIBERATE_MS);
    await fireEvent.press(screen.getByText('Erase and start over'));
    await pass(DELIBERATE_MS);
    mockPhone.events.length = 0;
    await fireEvent.press(screen.getByText('Erase everything'));
    await pass(0);
    return phone;
  }

  it('is finished by the next launch when flust stops halfway', async () => {
    const phone = await startOverWith(() => new Promise(() => undefined));
    expect(mockPhone.marker).toBe(true);
    await screen.unmount();
    // Another process: nothing of the erase cut short still runs.
    await pass(10 * STEP_LIMIT_MS);
    mockPhone.steps = createEraseSteps();
    mockPhone.service = createStorageService(phone.deps, undefined, mockPhone.steps);
    mockPhone.events.length = 0;

    await render(root);
    await pass(0);
    expect(mockPhone.events).toEqual(['marker', 'reset', 'filter', 'count', 'open']);
    expect(mockPhone.marker).toBe(false);
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it('offers to try again or safe mode when it fails, and never opens what is left', async () => {
    await startOverWith(() => Promise.reject(new Error('keystore unavailable')));

    expect(screen.getByText("Erasing isn't finished")).toBeOnTheScreen();
    expect(screen.getByText('Open safe mode')).toBeOnTheScreen();
    expect(mockPhone.events).toEqual(['reset']);
    expect(mockPhone.marker).toBe(true);
  });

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

  it('says that the filter goes too on an iPhone, and stays on Android with the icon', async () => {
    const GOES =
      'If the filter, app blocking or the setting that keeps apps from being deleted is on, it is turned off too.';
    const STAYS = 'The filter and the app icon stay as they are.';
    for (const [os, line, other] of [
      ['ios', GOES, STAYS],
      ['android', STAYS, GOES],
    ] as const) {
      jest.replaceProperty(Platform, 'OS', os);
      const fake = newPhone();
      const opened = await mockPhone.service?.open();
      if (opened?.ok !== true) throw new Error('Expected open storage');
      await opened.value.close();
      await fake.keyStore.remove();
      const { unmount } = await render(root);
      await pass(0);
      await pass(DELIBERATE_MS);
      await fireEvent.press(screen.getByText('Erase and start over'));
      expect(screen.getByText(line)).toBeOnTheScreen();
      expect(screen.queryByText(other)).toBeNull();
      await unmount();
    }
  });

  it('keeps the marker until the store is cleared, for a launch that has to finish', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await startOver(() => new Promise<void>(() => undefined));
    expect(mockPhone.events).toEqual(['reset', 'filter']);
    expect(mockPhone.marker).toBe(true);

    await pass(STEP_LIMIT_MS);
    expect(mockPhone.marker).toBe(false);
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
  await pass(DELIBERATE_MS);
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

const UNFINISHED = "Erasing didn't finish. Some data may still be here.";
const UNCHECKED = "flust can't tell whether an erase was cut short. Your data wasn't opened.";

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
  await pass(DELIBERATE_MS);
  mockPhone.events.length = 0;
  await fireEvent.press(screen.getByText('Try again'));
  await pass(0);

  expect(mockPhone.events).toEqual(['marker', 'reset']);
  expect(screen.getByText("Erasing isn't finished")).toBeOnTheScreen();
  expect(screen.queryByText('App open')).toBeNull();
  expect(mockPhone.marker).toBe(true);
});

it('does not run the erase again for a double tap that opens safe mode', async () => {
  await launchOnAStuckErase();
  await fireEvent.press(screen.getByText('Open safe mode'));
  mockPhone.events.length = 0;
  await fireEvent.press(screen.getByText('Try again'));
  await pass(0);
  expect(mockPhone.events).toEqual([]);
  expect(screen.getByText('Safe mode')).toBeOnTheScreen();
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
    await pass(DELIBERATE_MS);
    await fireEvent.press(retry);
    mockPhone.marker = false;
    await pass(DELIBERATE_MS);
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
    await pass(DELIBERATE_MS);
    await fireEvent.press(screen.getByText('Try again'));
    expect(mockPhone.events).toEqual(['marker', 'marker']);
    await fireEvent.press(screen.getByText('See the error report'));
    await pass(0);
    expect(screen.getByText('Error report')).toBeOnTheScreen();

    await pass(STEP_LIMIT_MS);
    expect(screen.getByText('Error report')).toBeOnTheScreen();
  });

  it.each([
    ['safe mode', openSafeModeUnchecked],
    [
      'the screen that offers it',
      async () => {
        newPhone();
        mockPhone.marker = new Error('storage unavailable');
        await render(root);
        await pass(0);
      },
    ],
  ])('does not close the help, opened from %s while it ran', async (_, open) => {
    await open();
    await pass(DELIBERATE_MS);
    mockPhone.marker = false;
    const [retry, help] = [
      screen.getByText('Try again'),
      screen.getByRole('button', { name: 'Need help?' }),
    ];
    await act(async () => {
      await Promise.all([fireEvent.press(retry), fireEvent.press(help)]);
    });
    await pass(STEP_LIMIT_MS);
    expect(screen.getByText('Someone to talk to')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Try again')).toBeOnTheScreen();
    expect(screen.queryByText('App open')).toBeNull();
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
    await pass(DELIBERATE_MS);
    mockPhone.marker = 'never';
    await fireEvent.press(screen.getByText('Try again'));
    await fireEvent.press(screen.getByText('Erase everything'));
    await pass(STEP_LIMIT_MS);
    expect(screen.getByText('Erase your data')).toBeOnTheScreen();
  });
});

describe('an erase that fails in safe mode', () => {
  async function eraseAndFail() {
    await pass(DELIBERATE_MS);
    await fireEvent.press(screen.getByText('Erase everything'));
    await fireEvent.press(screen.getByText('Erase your data'));
    await eraseEverything();
    await pass(0);
    expect(screen.getByText("Erasing isn't finished")).toBeOnTheScreen();
  }

  async function expectSafeModeThatOpensNothing() {
    await fireEvent.press(screen.getByText('Open safe mode'));
    expect(screen.getByText('See the error report')).toBeOnTheScreen();
    expect(screen.getByText(UNFINISHED)).toBeOnTheScreen();
    await pass(DELIBERATE_MS);
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(screen.queryByText('App open')).toBeNull();
    expect(mockPhone.events).not.toContain('open');

    mockPhone.removeKey = async () => undefined;
    await pass(DELIBERATE_MS);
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

// The key of the database is there and never reads again.
describe('storage that does not open', () => {
  const FIRST = "Your phone isn't ready yet. Unlock it, then try again.";
  const RESTART = "Secure storage isn't available. Restart the phone, then try again.";
  const NOT_OPEN = "flust can't open your data right now";
  const ERASED = 'Your data has been erased';
  const NEW_STORAGE = "flust can't set up its new storage. Try again.";
  const MAY_REMAIN = 'Your data may still be here. Restart the phone before choosing to erase.';

  afterEach(() => jest.restoreAllMocks());

  // A phone with data, whose stored key cannot be read. As on a phone, that key can be deleted, and
  // a new one can be read.
  async function phoneWithALostKey() {
    const fake = newPhone();
    const opened = await mockPhone.service?.open();
    if (opened?.ok !== true) throw new Error('Expected open storage');
    await opened.value.close();
    const key = fake.keyStore.value;
    const phone = { ...fake, unreadable: true };
    fake.keyStore.get = async () => {
      if (phone.unreadable && fake.keyStore.value === key) throw new Error('Keystore unavailable');
      return fake.keyStore.value;
    };
    return phone;
  }

  async function launch() {
    await render(root);
    await pass(0);
  }

  async function press(name: string) {
    await fireEvent.press(screen.getByRole('button', { name }));
    await pass(0);
  }

  // The buttons from top to bottom, with the one that only holds its place. The help is apart, at
  // the top.
  const places = () => {
    const help = screen.queryByRole('button', { name: 'Need help?' });
    return screen
      .getAllByRole('button', { includeHiddenElements: true })
      .filter((shown) => shown !== help);
  };

  function expectRetryAlone() {
    const [help, shown, ...others] = screen.getAllByRole('button');
    expect(help).toHaveTextContent('Need help?');
    expect(shown).toHaveTextContent('Try again');
    expect(others).toHaveLength(0);
  }

  function expectFirstFailure() {
    expect(screen.getByText(FIRST)).toBeOnTheScreen();
    expect(screen.queryByText(RESTART)).toBeNull();
    expectRetryAlone();
  }

  function expectWayOut() {
    expect(screen.getByText(RESTART)).toBeOnTheScreen();
    expect(screen.queryByText(FIRST)).toBeNull();
    const [help, first, second, ...others] = screen.getAllByRole('button');
    expect(help).toHaveTextContent('Need help?');
    expect(first).toHaveTextContent('Try again');
    expect(second).toHaveTextContent('Open safe mode');
    expect(others).toHaveLength(0);
  }

  async function resetEverything() {
    await pass(DELIBERATE_MS);
    await press('Erase and start over');
    await pass(DELIBERATE_MS);
    await press('Erase everything');
  }

  // After an erase, when storage does not open again.
  function expectErasedAndClosed() {
    expect(screen.getByText(ERASED)).toBeOnTheScreen();
    expect(screen.queryByText(NOT_OPEN)).toBeNull();
    expect(screen.getByText(RESTART)).toBeOnTheScreen();
    expectRetryAlone();
  }

  async function openSafeMode() {
    await launch();
    await press('Try again');
    await press('Open safe mode');
  }

  async function eraseFromSafeMode() {
    await pass(DELIBERATE_MS);
    await press('Erase everything');
    await press('Erase your data');
    await eraseEverything();
    await pass(0);
  }

  it('offers safe mode once a retry has failed, never at the first failure', async () => {
    await phoneWithALostKey();
    await launch();
    expect(screen.getByText(NOT_OPEN)).toBeOnTheScreen();
    expectFirstFailure();

    await press('Try again');
    expect(screen.getByText(NOT_OPEN)).toBeOnTheScreen();
    expectWayOut();
    await press('Try again');
    expectWayOut();
    expect(mockPhone.events).not.toContain('reset');
  });

  it('opens when the retry works', async () => {
    const phone = await phoneWithALostKey();
    await launch();
    phone.unreadable = false;
    await press('Try again');
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it('counts only a press, not time or a return from the background', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
      listeners.push(listener);
      return { remove: () => undefined };
    });
    await phoneWithALostKey();
    await launch();
    for (const state of ['background', 'active'] as const) {
      await act(async () => listeners.forEach((listener) => listener(state)));
      await pass(60_000);
    }
    expectFirstFailure();
    expect(mockPhone.events.filter((event) => event === 'open')).toHaveLength(1);
  });

  it('asks for one more retry after a relaunch', async () => {
    await phoneWithALostKey();
    await launch();
    await press('Try again');
    expectWayOut();
    await screen.unmount();

    await launch();
    expectFirstFailure();
    await press('Try again');
    expectWayOut();
  });

  it('offers safe mode for storage that still cannot be reached too', async () => {
    newPhone();
    mockPhone.service = {
      ...(mockPhone.service as StorageService),
      open: async () => err('storage-unavailable'),
    };
    await launch();
    expect(screen.queryByText('Open safe mode')).toBeNull();
    await press('Try again');
    expect(
      screen.getByText(
        "flust still couldn't reach its storage. Check that there is space left, restart the phone, then try again.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Open safe mode')).toBeOnTheScreen();
  });

  it.each(['cipher-unavailable', 'schema-too-new', 'migration-failed'] as const)(
    'never offers safe mode for %s',
    async (failure) => {
      newPhone();
      mockPhone.service = {
        ...(mockPhone.service as StorageService),
        open: async () => err(failure),
      };
      await launch();
      await press('Try again');
      await press('Try again');
      expect(screen.queryByText('Open safe mode')).toBeNull();
    },
  );

  it('does not count a retry of a failure that an update settles', async () => {
    newPhone();
    const service = mockPhone.service as StorageService;
    mockPhone.service = { ...service, open: async () => err('schema-too-new') };
    await launch();
    mockPhone.service = { ...service, open: async () => err('key-unavailable') };
    await press('Try again');
    expectFirstFailure();
  });

  it('does not offer safe mode when the retry fails for a reason that an update settles', async () => {
    await phoneWithALostKey();
    await launch();
    const service = mockPhone.service as StorageService;
    mockPhone.service = { ...service, open: async () => err('schema-too-new') };
    await press('Try again');
    expect(screen.getByText(/newer version/)).toBeOnTheScreen();
    expectRetryAlone();
  });

  it('says in safe mode why it opened, and tries again from there', async () => {
    const phone = await phoneWithALostKey();
    await openSafeMode();
    expect(screen.getByText('Safe mode')).toBeOnTheScreen();
    expect(
      screen.getByText("flust couldn't open its storage, even after trying again."),
    ).toBeOnTheScreen();
    expect(screen.getByText(MAY_REMAIN)).toBeOnTheScreen();
    await pass(DELIBERATE_MS);
    await press('Try again');
    expectWayOut();

    await press('Open safe mode');
    phone.unreadable = false;
    await pass(DELIBERATE_MS);
    await press('Try again');
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it('asks for the phone to be unlocked before the error report', async () => {
    await phoneWithALostKey();
    await openSafeMode();
    jest.mocked(deviceSecurity).mockResolvedValue({ kind: 'passcode' });
    jest.mocked(authenticate).mockResolvedValue('cancelled');
    await press('See the error report');
    expect(screen.queryByText('Error report')).toBeNull();
    expect(screen.getByText("The phone didn't confirm it's you.")).toBeOnTheScreen();

    jest.mocked(authenticate).mockResolvedValue('success');
    await press('See the error report');
    expect(screen.getByText('Error report')).toBeOnTheScreen();
  });

  it('erases without the key, then opens as new', async () => {
    const phone = await phoneWithALostKey();
    const lost = phone.keyStore.value;
    await openSafeMode();
    mockPhone.events.length = 0;
    await eraseFromSafeMode();
    expect(screen.getByText('App open')).toBeOnTheScreen();
    expect(mockPhone.events).toEqual(['reset', 'filter', 'open']);
    expect(mockPhone.marker).toBe(false);
    expect(phone.keyStore.value).not.toBeNull();
    expect(phone.keyStore.value).not.toBe(lost);
  });

  it('says that the data is erased when no new key can be made', async () => {
    const phone = await phoneWithALostKey();
    phone.keyStore.failSet = true;
    await openSafeMode();
    await eraseFromSafeMode();
    expect(phone.disk.stored.size).toBe(0);
    expectErasedAndClosed();

    await press('Try again');
    expect(screen.getByText(ERASED)).toBeOnTheScreen();
    expectWayOut();
    await press('Open safe mode');
    expect(screen.queryByText(MAY_REMAIN)).toBeNull();

    phone.keyStore.failSet = false;
    await pass(DELIBERATE_MS);
    await press('Try again');
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it("says so after the screen of Apple's filter too", async () => {
    const phone = await phoneWithALostKey();
    phone.keyStore.failSet = true;
    mockPhone.turnFilterOff = refuse;
    await openSafeMode();
    await eraseFromSafeMode();
    expect(screen.getByText(FILTER_LEFT)).toBeOnTheScreen();
    await press('Continue');
    expectErasedAndClosed();
  });

  it('says so after a launch that finished an erase', async () => {
    const phone = newPhone();
    phone.keyStore.failSet = true;
    mockPhone.marker = true;
    await launch();
    expectErasedAndClosed();
  });

  it('says so after a reset of data that cannot be decrypted', async () => {
    const phone = await phoneWithALostKey();
    await phone.keyStore.remove();
    phone.keyStore.failSet = true;
    await launch();
    await resetEverything();
    expectErasedAndClosed();
  });

  it('starts from a first failure again after a reset, whatever was tried before', async () => {
    const phone = await phoneWithALostKey();
    phone.keyStore.failSet = true;
    await launch();
    await phone.keyStore.remove();
    await press('Try again');
    await resetEverything();
    expectErasedAndClosed();
  });

  it('never says that data is lost when it is the new file that does not open', async () => {
    newPhone();
    mockPhone.marker = true;
    const service = mockPhone.service as StorageService;
    mockPhone.service = { ...service, open: async () => err('database-unreadable') };
    await launch();
    expect(screen.getByText(ERASED)).toBeOnTheScreen();
    expect(
      screen.getByText("flust couldn't set up its new storage. Nothing has been saved in it."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/decrypted|recover|damaged/)).toBeNull();

    mockPhone.service = { ...mockPhone.service, reset: async () => err('reset-failed') };
    await resetEverything();
    expect(screen.getByText("Erasing isn't finished")).toBeOnTheScreen();
    expect(screen.queryByText(ERASED)).toBeNull();
  });

  it('never says that nothing was erased when a new database cannot be set up after an erase', async () => {
    newPhone();
    mockPhone.marker = true;
    mockPhone.service = {
      ...(mockPhone.service as StorageService),
      open: async () => err('migration-failed'),
    };
    await launch();
    expect(screen.getByText(ERASED)).toBeOnTheScreen();
    expect(screen.getByText(NEW_STORAGE)).toBeOnTheScreen();
    expect(screen.queryByText(/Nothing was erased/)).toBeNull();
  });

  describe('a restore that fails once storage has opened', () => {
    async function restoreAndFail() {
      await fireEvent.press(screen.getByText('Restore'));
      await pass(0);
      expect(screen.getByText("flust can't open your data. Try again.")).toBeOnTheScreen();
      expect(screen.getByText(NOT_OPEN)).toBeOnTheScreen();
      expectRetryAlone();
    }

    it('is a first failure, whatever was tried again before', async () => {
      const phone = await phoneWithALostKey();
      await launch();
      await press('Try again');
      phone.unreadable = false;
      await press('Try again');
      await restoreAndFail();
    });

    it('does not say that the data was erased, after an earlier erase', async () => {
      newPhone();
      await launch();
      await fireEvent.press(screen.getByText('App open'));
      await pass(0);
      await restoreAndFail();
    });
  });

  describe('repeated taps', () => {
    // The clock of a test starts near 0, where every button would seem to have just shown.
    beforeEach(() => jest.advanceTimersByTimeAsync(5000));

    // Someone who goes on tapping at one place: the first button of each screen, or the last.
    async function tapOn(which: 0 | -1, everyMs: number) {
      for (let tap = 0; tap < 12; tap += 1) {
        const button = places().at(which);
        await fireEvent.press(button as NonNullable<typeof button>);
        await pass(everyMs);
        expect(mockPhone.events).not.toContain('reset');
      }
    }

    const RHYTHMS = [100, 900, 1050, 1300, 2000];

    it.each(RHYTHMS)('never erase through the reset screen, every %i ms', async (everyMs) => {
      const phone = await phoneWithALostKey();
      await launch();
      await phone.keyStore.remove();
      await tapOn(0, everyMs);
    });

    it.each(RHYTHMS)('never erase through safe mode, every %i ms', async (everyMs) => {
      await phoneWithALostKey();
      await launch();
      await press('Try again');
      await tapOn(-1, everyMs);
    });

    const layoutOf = (button: ReturnType<typeof places>[number] | undefined) => {
      const style: unknown = button?.props.style;
      const { opacity: _opacity, ...layout } = StyleSheet.flatten(style as object) as {
        opacity?: number;
      };
      return layout;
    };

    it('keep "Try again" at its place, with nothing under it that answers', async () => {
      await phoneWithALostKey();
      await launch();
      const [retry, place, ...others] = places();
      expect(others).toHaveLength(0);
      expect(place).toHaveTextContent('Open safe mode');
      expect(place).toBeDisabled();
      const held = place?.parent;
      expect(held).toHaveStyle({ opacity: 0 });
      expect(held).toHaveProp('accessibilityElementsHidden', true);
      expect(held).toHaveProp('importantForAccessibility', 'no-hide-descendants');
      const before = [layoutOf(retry), layoutOf(place)];
      await fireEvent.press(place as NonNullable<typeof place>);
      await pass(0);
      expect(screen.queryByText('Safe mode')).toBeNull();
      expectFirstFailure();

      await press('Try again');
      // The same buttons, of the same size, in the same order, at the bottom of the screen.
      expect(places().map((button) => button.children.length)).toEqual([1, 1]);
      expect(places().map(layoutOf)).toEqual(before);
      expectWayOut();
    });

    it('never open the erase from the button that opened safe mode', async () => {
      await phoneWithALostKey();
      await openSafeMode();
      for (let tap = 0; tap < 10; tap += 1) {
        await press('Erase everything');
        await pass(DELIBERATE_MS / 2);
      }
      expect(screen.getByText('Safe mode')).toBeOnTheScreen();

      await pass(DELIBERATE_MS);
      await press('Erase everything');
      expect(screen.getByText('Erase your data')).toBeOnTheScreen();
    });

    it('never erase when a retry finds that the key is gone', async () => {
      const phone = await phoneWithALostKey();
      await launch();
      await phone.keyStore.remove();
      await press('Try again');
      for (let tap = 0; tap < 10; tap += 1) {
        await press('Erase and start over');
        await pass(DELIBERATE_MS / 2);
      }
      expect(screen.getByText('Erase and start over')).toBeOnTheScreen();

      await pass(DELIBERATE_MS);
      await press('Erase and start over');
      for (let tap = 0; tap < 10; tap += 1) {
        await press('Erase everything');
        await pass(DELIBERATE_MS / 2);
      }
      expect(mockPhone.events).not.toContain('reset');
    });
  });

  it.each([
    ['ios', 1],
    ['android', 0],
  ] as const)('reads each retry that fails aloud, on %s', async (os, spoken) => {
    jest.replaceProperty(Platform, 'OS', os);
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => undefined)
      .mockClear();
    await phoneWithALostKey();
    await launch();
    expect(screen.getByText(FIRST)).toHaveProp('accessibilityLiveRegion', 'none');
    // The title is read too, before it (src/ui/in-place.test.tsx).
    const read = () => announce.mock.calls.filter(([text]) => text === RESTART);
    expect(read()).toEqual([]);
    for (const time of [1, 2]) {
      await press('Try again');
      expect(screen.getByText(RESTART)).toHaveProp('accessibilityLiveRegion', 'polite');
      expect(read()).toHaveLength(time * spoken);
    }
    if (spoken > 0) expect(announce).toHaveBeenLastCalledWith(RESTART, { queue: true });
  });

  it('gives an erase that fails to the screen that keeps the app closed', async () => {
    await phoneWithALostKey();
    await openSafeMode();
    const { removeKey } = mockPhone;
    mockPhone.removeKey = () => Promise.reject(new Error('keystore unavailable'));
    await eraseFromSafeMode();
    expect(screen.getByText("Erasing isn't finished")).toBeOnTheScreen();
    expect(screen.getByText('Open safe mode')).toBeOnTheScreen();
    expect(mockPhone.marker).toBe(true);

    mockPhone.removeKey = removeKey;
    await press('Try again');
    expect(screen.getByText('App open')).toBeOnTheScreen();
  });

  it('does not open safe mode over a retry pressed in the same frame', async () => {
    await phoneWithALostKey();
    await launch();
    await press('Try again');
    const service = mockPhone.service as StorageService;
    type Opened = Awaited<ReturnType<StorageService['open']>>;
    let answer: (result: Opened) => void = () => undefined;
    const open = () => new Promise<Opened>((resolve) => void (answer = resolve));
    mockPhone.service = { ...service, open };
    const [retry, safeMode] = [screen.getByText('Try again'), screen.getByText('Open safe mode')];
    await act(async () => {
      await Promise.all([fireEvent.press(retry), fireEvent.press(safeMode)]);
    });
    await pass(0);
    expect(screen.queryByText('Safe mode')).toBeNull();

    answer(err('key-unavailable'));
    await pass(0);
    expectWayOut();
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
    await pass(DELIBERATE_MS);
    mockPhone.events.length = 0;
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(screen.queryByText('App open')).toBeNull();
    expect(mockPhone.events).not.toContain('open');

    mockPhone.writeMarker = null;
    written();
    await pass(0);
    await pass(DELIBERATE_MS);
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
    expect(screen.getByText("Erasing isn't finished")).toBeOnTheScreen();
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
