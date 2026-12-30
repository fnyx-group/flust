import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AppState, Platform, TextInput } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import type { StorageService } from '@/data/storage-service';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import { COUNTDOWN_MS } from '@/domain/urge';
import { i18n } from '@/lib/i18n';
import { createEraseSteps } from '@/lib/erase-steps';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';
import { seedJourney } from './seed';

// The action of a long press on flust's icon, over the whole app: its real routes, gates and
// database, with a stand-in for the phone (docs/decisions/0073-urge-from-the-icon.md).

const mockApp: { service: StorageService | null } = { service: null };
const mockSteps = createEraseSteps();
const mockSecurity = { kind: 'none' };

// What modules/flust-privacy does: a tap waits until it is taken, and a running flust hears of it.
const mockIcon = {
  label: null as string | null,
  tappedAt: null as number | null,
  listeners: new Set<() => void>(),
};

jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: {
    elapsedMs: () => Date.now(),
    setDarkSystemBars: async () => undefined,
    setIconAction: async (label: string) => void (mockIcon.label = label),
    clearIconAction: async () => void (mockIcon.label = null),
    takeIconTap: async () => {
      const { tappedAt } = mockIcon;
      mockIcon.tappedAt = null;
      return tappedAt;
    },
    addListener: (_: string, listener: () => void) => {
      mockIcon.listeners.add(listener);
      return { remove: () => mockIcon.listeners.delete(listener) };
    },
  },
}));
jest.mock('@/data/native', () => ({
  storageService: {
    open: () => mockApp.service?.open(),
    reset: (storage: Storage | null) => mockApp.service?.reset(storage),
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
jest.mock('@/features/lock/local-auth', () => ({
  authenticateHoweverLate: async () => 'success',
  deviceSecurity: async () => ({ ...mockSecurity }),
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

const { createStorageService } =
  jest.requireActual<typeof import('@/data/storage-service')>('@/data/storage-service');

const NOW = Date.UTC(2026, 11, 30, 12);
// Long after, and before the first rank, which would open its own screen.
const LATER = 20 * MS_PER_HOUR;
type Phone = ReturnType<typeof createFakeStorage>;

let app: Awaited<ReturnType<typeof renderRouter>>;
let listeners: ((state: string) => void)[] = [];

const pass = (ms = 1_000) => act(async () => jest.advanceTimersByTimeAsync(ms));
const go = async (state: string) => {
  await act(async () => [...listeners].forEach((listener) => listener(state)));
  await pass();
};
const button = (name: string) => screen.getByRole('button', { name });
const press = async (name: string) => {
  await fireEvent.press(button(name));
  await pass();
};

async function phoneWith({ started = true, locked = false } = {}): Promise<Phone> {
  const phone = createFakeStorage();
  const storage = unwrap(await openStorage(phone.deps));
  if (locked) unwrap(await storage.lock.saveSettings({ enabled: true, delay: 0 }));
  await storage.close();
  if (started) await seedJourney(phone, journeyOf(NOW));
  return phone;
}

async function launch(phone: Phone) {
  mockApp.service = createStorageService(phone.deps, undefined, mockSteps);
  app = await renderRouter('./src/app');
  await pass();
}

async function push(path: '/note' | '/help' | '/emergency' | '/check-in') {
  await act(async () => router.push(path));
  await pass();
}

// The phone notes the tap, then tells a flust that is there.
async function tapIcon() {
  mockIcon.tappedAt = Date.now();
  await act(async () => mockIcon.listeners.forEach((listener) => listener()));
  await pass();
}

// The phone sleeps: the clock that counts sleep moves, and the timers do not.
const sleep = (ms: number) => jest.setSystemTime(Date.now() + ms);

const openScreens = () =>
  app.getRouterState()?.routes[0]?.state?.routes.map(({ name }) => name) ?? [];

async function visits(phone: Phone) {
  const raw = await phone.rawDatabase();
  const rows = await raw.all('SELECT outcome FROM urge_event');
  await raw.close();
  return rows.map(({ outcome }) => outcome);
}

const note = () => screen.getByLabelText('Note text', { includeHiddenElements: true });

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  jest.replaceProperty(Platform, 'OS', 'android');
  Object.assign(TextInput.prototype, { setSelection: () => undefined });
  Object.assign(mockIcon, { label: null, tappedAt: null });
  mockIcon.listeners.clear();
  mockSecurity.kind = 'none';
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    const heard = listener as (state: string) => void;
    listeners.push(heard);
    return { remove: () => void (listeners = listeners.filter((other) => other !== heard)) };
  });
});
afterEach(async () => {
  await i18n.changeLanguage('en');
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('a tap on the action of the icon', () => {
  it('starts flust on the urge screen, over home, and records one visit', async () => {
    const phone = await phoneWith();
    mockIcon.tappedAt = Date.now();
    await launch(phone);

    expect(openScreens()).toEqual(['(tabs)', 'emergency']);
    expect(await visits(phone)).toEqual([null]);
    await press('Close');
    expect(app.getPathname()).toBe('/');
    expect(await visits(phone)).toEqual(['closed']);
  });

  it('opens nothing when flust is started from its icon', async () => {
    const phone = await phoneWith();
    await launch(phone);

    expect(openScreens()).toEqual(['(tabs)']);
    expect(await visits(phone)).toEqual([]);
  });

  it('comes over another screen, which is still there after', async () => {
    const phone = await phoneWith();
    await launch(phone);
    await push('/help');
    await tapIcon();

    expect(openScreens()).toEqual(['(tabs)', 'help', 'emergency']);
    await press('Close');
    expect(app.getPathname()).toBe('/help');
  });

  it('changes nothing on an urge screen in front', async () => {
    const phone = await phoneWith();
    await launch(phone);
    await push('/emergency');
    await tapIcon();
    await tapIcon();

    expect(openScreens()).toEqual(['(tabs)', 'emergency']);
    expect(await visits(phone)).toEqual([null]);
  });

  it('closes the help over the urge screen, whose visit goes on', async () => {
    const phone = await phoneWith();
    await launch(phone);
    await push('/emergency');
    await push('/help');
    await tapIcon();

    expect(openScreens()).toEqual(['(tabs)', 'emergency']);
    expect(await visits(phone)).toEqual([null]);
  });

  it('records another visit once the first one is over', async () => {
    const phone = await phoneWith();
    await launch(phone);
    await tapIcon();
    await press('I held on');
    expect(app.getPathname()).toBe('/held');
    expect(screen.queryByRole('button', { name: 'Go back' })).toBeNull();
    await press('Back to home');
    expect(app.getPathname()).toBe('/');
    await tapIcon();

    expect(openScreens()).toEqual(['(tabs)', 'emergency']);
    expect(await visits(phone)).toEqual(['held', null]);
  });
});

describe('on the calm screen after an urge held', () => {
  it('opens a new urge screen in its place', async () => {
    const phone = await phoneWith();
    await launch(phone);
    await tapIcon();
    await press('I held on');
    expect(openScreens()).toEqual(['(tabs)', 'held']);
    await tapIcon();

    expect(openScreens()).toEqual(['(tabs)', 'emergency']);
    expect(await visits(phone)).toEqual(['held', null]);
    await press('I held on');
    await press('Back to home');
    expect(app.getPathname()).toBe('/');
    expect(await visits(phone)).toEqual(['held', 'held']);
  });

  it('takes it away under another screen, which stays', async () => {
    await launch(await phoneWith());
    await tapIcon();
    await press('I held on');
    await push('/check-in');
    await tapIcon();

    expect(openScreens()).toEqual(['(tabs)', 'check-in', 'emergency']);
  });
});

describe('on an urge screen left open', () => {
  it('stays while the countdown runs, even asleep', async () => {
    const phone = await phoneWith();
    await launch(phone);
    await tapIcon();
    await go('background');
    sleep(COUNTDOWN_MS - MS_PER_MINUTE);
    await tapIcon();
    await go('active');

    expect(openScreens()).toEqual(['(tabs)', 'emergency']);
    expect(await visits(phone)).toEqual([null]);
  });

  // The tap comes before flust is active again, when the countdown on the screen has not caught up.
  it('opens a new one much later, and ends the old visit as closed', async () => {
    const phone = await phoneWith();
    await launch(phone);
    await tapIcon();
    await go('background');
    sleep(LATER);
    await tapIcon();
    await go('active');

    expect(openScreens()).toEqual(['(tabs)', 'emergency']);
    expect(app.getPathname()).toBe('/emergency');
    expect(screen.getByRole('timer', { name: '20 minutes left' })).toBeOnTheScreen();
    expect(await visits(phone)).toEqual(['closed', null]);
    await tapIcon();
    expect(await visits(phone)).toEqual(['closed', null]);
    await press('I held on');
    expect(app.getPathname()).toBe('/held');
    await press('Back to home');
    expect(app.getPathname()).toBe('/');
    expect(await visits(phone)).toEqual(['closed', 'held']);
  });

  it('keeps the note written over the old one', async () => {
    const phone = await phoneWith();
    await launch(phone);
    await push('/emergency');
    await push('/note');
    await fireEvent.changeText(note(), 'By the water');
    sleep(LATER);
    await tapIcon();

    expect(openScreens()).toEqual(['(tabs)', 'note', 'emergency']);
    expect(await visits(phone)).toEqual(['closed', null]);
    await press('Close');
    expect(app.getPathname()).toBe('/note');
    expect(note().props.value).toBe('By the water');
    expect(await visits(phone)).toEqual(['closed', 'closed']);
  });
});

describe('while a note is being written', () => {
  it('comes over it, and the text is there after', async () => {
    await launch(await phoneWith());
    await push('/note');
    await fireEvent.changeText(note(), 'By the water');
    await tapIcon();

    expect(openScreens()).toEqual(['(tabs)', 'note', 'emergency']);
    await press('Close');
    expect(app.getPathname()).toBe('/note');
    expect(note().props.value).toBe('By the water');
  });

  it('goes back to it from the calm screen, whose button does not speak of home', async () => {
    await launch(await phoneWith());
    await push('/note');
    await fireEvent.changeText(note(), 'By the water');
    await tapIcon();
    await press('I held on');

    expect(screen.queryByRole('button', { name: 'Back to home' })).toBeNull();
    await press('Go back');
    expect(app.getPathname()).toBe('/note');
    expect(note().props.value).toBe('By the water');
  });

  it('leaves it over the urge screen that offered it', async () => {
    const phone = await phoneWith();
    await launch(phone);
    await push('/emergency');
    await push('/note');
    await fireEvent.changeText(note(), 'By the water');
    await tapIcon();

    expect(openScreens()).toEqual(['(tabs)', 'emergency', 'note']);
    expect(note().props.value).toBe('By the water');
    expect(await visits(phone)).toEqual([null]);
  });

  it('hides the question it was asking, which comes back after', async () => {
    const sheets = () =>
      screen.container
        .queryAll((node) => node.type === 'Modal' || node.type === 'RCTModalHostView')
        .filter((node) => node.props.visible !== false).length;
    await launch(await phoneWith());
    await push('/note');
    await fireEvent.changeText(note(), 'By the water');
    await press('Close');
    expect(sheets()).toBe(1);
    await tapIcon();

    expect(app.getPathname()).toBe('/emergency');
    expect(sheets()).toBe(0);
    await press('Close');
    expect(app.getPathname()).toBe('/note');
    expect(sheets()).toBe(1);
  });
});

describe('with flust locked', () => {
  beforeEach(() => {
    mockSecurity.kind = 'passcode';
  });

  it('shows the lock first at launch, then the urge screen', async () => {
    const phone = await phoneWith({ locked: true });
    mockIcon.tappedAt = Date.now();
    await launch(phone);

    expect(button('Enter passcode')).toBeOnTheScreen();
    expect(button('Need help?')).toBeOnTheScreen();
    expect(await visits(phone)).toEqual([]);
    await press('Enter passcode');
    expect(openScreens()).toEqual(['(tabs)', 'emergency']);
    expect(await visits(phone)).toEqual([null]);
  });

  it('waits for the unlock when flust comes back', async () => {
    const phone = await phoneWith({ locked: true });
    await launch(phone);
    await press('Enter passcode');
    await go('background');
    await tapIcon();
    await go('active');

    expect(button('Enter passcode')).toBeOnTheScreen();
    expect(openScreens()).toEqual(['(tabs)']);
    expect(await visits(phone)).toEqual([]);
    await press('Enter passcode');
    expect(openScreens()).toEqual(['(tabs)', 'emergency']);
    expect(await visits(phone)).toEqual([null]);
  });

  // The process goes on after a swipe, with the filter on, and so does what JavaScript holds.
  it('drops the tap when flust is swiped away at the lock', async () => {
    const phone = await phoneWith({ locked: true });
    await launch(phone);
    await press('Enter passcode');
    await go('background');
    await tapIcon();
    await go('active');
    expect(button('Enter passcode')).toBeOnTheScreen();
    await app.unmount();

    await launch(phone);
    await press('Enter passcode');
    expect(openScreens()).toEqual(['(tabs)']);
    await go('background');
    await go('active');
    await press('Enter passcode');
    expect(openScreens()).toEqual(['(tabs)']);
    expect(await visits(phone)).toEqual([]);
  });

  it('drops the tap of someone who comes back to the lock screen later', async () => {
    const phone = await phoneWith({ locked: true });
    await launch(phone);
    await press('Enter passcode');
    await go('background');
    await tapIcon();
    await go('active');
    await go('background');
    sleep(LATER);
    await go('active');
    await press('Enter passcode');

    expect(openScreens()).toEqual(['(tabs)']);
    expect(await visits(phone)).toEqual([]);
  });

  it('drops an old tap that waited for the first unlock', async () => {
    const phone = await phoneWith({ locked: true });
    mockIcon.tappedAt = Date.now();
    await launch(phone);
    sleep(LATER);
    await press('Enter passcode');

    expect(openScreens()).toEqual(['(tabs)']);
    expect(await visits(phone)).toEqual([]);
  });

  it('keeps a note written before the lock', async () => {
    await launch(await phoneWith({ locked: true }));
    await press('Enter passcode');
    await push('/note');
    await fireEvent.changeText(note(), 'By the water');
    await go('background');
    await tapIcon();
    await go('active');
    await press('Enter passcode');

    expect(openScreens()).toEqual(['(tabs)', 'note', 'emergency']);
    await press('Close');
    expect(note().props.value).toBe('By the water');
  });
});

describe('before the onboarding is over', () => {
  it('offers no action, and drops the tap of one left on the home screen', async () => {
    const phone = await phoneWith({ started: false });
    mockIcon.label = 'Breathe';
    mockIcon.tappedAt = Date.now();
    await launch(phone);

    expect(mockIcon).toMatchObject({ label: null, tappedAt: null });
    expect(app.getPathname()).toBe('/onboarding');
    await tapIcon();
    expect(mockIcon.tappedAt).toBeNull();
    expect(openScreens()).toEqual(['onboarding']);
    expect(await visits(phone)).toEqual([]);
  });
});

it('names the action in the language of flust', async () => {
  await launch(await phoneWith());
  expect(mockIcon.label).toBe('Breathe');
  await act(async () => {
    await i18n.changeLanguage('fr');
  });
  expect(mockIcon.label).toBe('Respirer');
});
