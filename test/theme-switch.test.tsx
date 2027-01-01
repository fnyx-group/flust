import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as SplashScreen from 'expo-splash-screen';
import { isValidElement } from 'react';
import { AppState, Platform, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';

import type { LaunchMode } from '@/data/launch-guard';
import { openStorage } from '@/data/open-storage';
import type { Storage } from '@/data/open-storage';
import type { StorageService } from '@/data/storage-service';
import { RANKS } from '@/domain/ranks';
import { MS_PER_DAY, MS_PER_HOUR } from '@/domain/time';
import { applyTheme } from '@/features/appearance/theme-choice';
import { PHONE_THEME } from '@/features/appearance/theme-preference';
import type { DeviceSecurity } from '@/features/lock/local-auth';
import { createEraseSteps, type EraseSteps } from '@/lib/erase-steps';
import { seal, themes, violet, type ThemeName } from '@/ui/palettes';

import { journeyOf, unwrap } from './arbitraries';
import { fakePhoneTheme } from './fakes/fake-phone-theme';
import { createFakeStorage } from './fakes/fake-storage';
import { roundViewsNotKept } from './round-views';
import { seedJourney } from './seed';
import { smallIconButtons } from './touch-targets';

// The theme through the real app: every route, every gate and the real database, on an Android
// phone whose theme changes.

const mockApp: {
  elapsed: number;
  steps: EraseSteps;
  service: StorageService | null;
  security: DeviceSecurity;
  eraseFilter: () => Promise<void>;
  darkBars: boolean | null;
  launchMode: LaunchMode;
} = {
  elapsed: 3_600_000,
  steps: createEraseSteps(),
  service: null,
  security: { kind: 'none' },
  eraseFilter: async () => undefined,
  darkBars: null,
  launchMode: 'normal',
};

// The preset replaces the hook with one that always says light.
jest.unmock('react-native/Libraries/Utilities/useColorScheme');
jest.mock('react-native/Libraries/Utilities/NativeAppearance', () => ({
  __esModule: true,
  default: jest.requireActual<typeof import('./fakes/fake-phone-theme')>('./fakes/fake-phone-theme')
    .nativeAppearance,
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
  eraseFilter: () => mockApp.eraseFilter(),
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
  launchGuard: { begin: async () => mockApp.launchMode, finish: async () => true },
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
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: {
    elapsedMs: () => mockApp.elapsed,
    setDarkSystemBars: async (dark: boolean) => void (mockApp.darkBars = dark),
  },
}));
jest.mock('@/features/lock/local-auth', () => ({
  authenticateHoweverLate: async () => 'success',
  deviceSecurity: async () => mockApp.security,
}));
jest.mock('@/features/lock/privacy-screen', () => ({ protectScreen: () => undefined }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: async () => true,
  hideAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('@expo-google-fonts/inter-tight/400Regular', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/500Medium', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/600SemiBold', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/700Bold', () => ({}));

const { createStorageService } =
  jest.requireActual<typeof import('@/data/storage-service')>('@/data/storage-service');

const NOW = Date.UTC(2026, 11, 22, 12);
const DAYS = 9;

const pass = (ms: number) =>
  act(async () => {
    mockApp.elapsed += ms;
    await jest.advanceTimersByTimeAsync(ms);
  });

let listeners: ((state: string) => void)[] = [];
const become = (state: string) =>
  act(async () => [...listeners].forEach((listener) => listener(state)));
const phoneBecomes = async (theme: ThemeName) => {
  await act(async () => fakePhoneTheme.change(theme));
  await pass(0);
};

type Phone = ReturnType<typeof createFakeStorage>;

async function newPhone(prepare: (storage: Storage) => Promise<unknown> = async () => undefined) {
  const phone = createFakeStorage();
  const storage = unwrap(await openStorage(phone.deps));
  // Announced already, so that every launch opens on the same screen.
  const earned = RANKS.filter((rank) => rank.threshold <= DAYS).map((rank) => rank.id);
  unwrap(await storage.ranks.unlock(earned));
  await prepare(storage);
  await storage.close();
  await seedJourney(phone, journeyOf(NOW - DAYS * MS_PER_DAY));
  return phone;
}

let running = false;

const followsPhone = (storage: Storage) => storage.settings.saveTheme(PHONE_THEME);

// One run of flust, in a new process: the choice is not known until storage opens.
async function launch(phone: Phone, url: Href = '/', theme: ThemeName = 'light') {
  if (running) await screen.unmount();
  running = true;
  listeners = [];
  applyTheme(null);
  fakePhoneTheme.change(theme);
  fakePhoneTheme.forget();
  mockApp.steps = createEraseSteps();
  mockApp.service = createStorageService(phone.deps, undefined, mockApp.steps);
  await renderRouter('./src/app');
  await pass(0);
  if (url !== '/') await act(async () => router.push(url));
  await pass(1_000);
}

async function press(name: string) {
  const found = screen.getAllByText(name);
  await fireEvent.press(found[found.length - 1] as NonNullable<(typeof found)[0]>);
  await pass(0);
}

// What is on screen, without the ids that React gives each mount, nor the elements that a list keeps
// in its props, whose own drawing is there too.
const picture = () =>
  JSON.stringify(screen.toJSON(), (_, value: unknown) =>
    isValidElement(value) ? undefined : value,
  ).replace(/(emblem|_r_|:r)[0-9a-z_]+:?/g, 'id');

// The background of the route itself, around the screen that has this button.
function behind(name: string) {
  let host = screen.getByRole('button', { name }).parent;
  while (host !== null && host.type !== 'RNSScreenContentWrapper') host = host.parent;
  return StyleSheet.flatten<ViewStyle>(host?.props.style)?.backgroundColor;
}

// The colors that only one theme has.
function coloredIn(name: ThemeName): boolean {
  const values = (theme: ThemeName) => new Set(Object.values(themes[theme].colors));
  const others = values(name === 'light' ? 'dark' : 'light');
  const drawn = picture();
  const own = [...values(name)].some((color) => drawn.includes(color));
  return own && ![...others].some((color) => !values(name).has(color) && drawn.includes(color));
}

beforeEach(() => {
  running = false;
  mockApp.launchMode = 'normal';
  mockApp.security = { kind: 'none' };
  mockApp.eraseFilter = async () => undefined;
  jest.useFakeTimers({ now: NOW });
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(SplashScreen.hideAsync).mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener as (state: string) => void);
    return { remove: () => void (listeners = listeners.filter((one) => one !== listener)) };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const screens: Href[] = [
  '/',
  '/journal',
  '/journey',
  '/ranks',
  '/settings',
  '/statistics',
  '/check-in',
  '/note',
  '/lapse',
  '/help',
  '/reminders',
  '/lock-settings',
  '/reasons-and-plans',
  '/trusted-person',
  '/backup',
  '/restore',
  '/check-backup',
  '/export',
  '/erase',
  '/about',
  '/language',
  '/appearance',
  '/data',
  '/discreet',
  '/licenses',
  '/error-report',
  '/filter',
];

// A screen that kept a color of the theme before would differ from one opened in the new theme.
describe('a change of the phone on an open screen', () => {
  it.each(screens)('redraws %s as if it had opened in the new theme', async (url) => {
    const phone = await newPhone(followsPhone);
    await launch(phone, url, 'dark');
    const dark = picture();
    expect(coloredIn('dark')).toBe(true);

    await launch(phone, url, 'light');
    expect(coloredIn('light')).toBe(true);
    await phoneBecomes('dark');
    expect(picture()).toBe(dark);
  });
});

// On Android, a background that comes later to such a view would be square (src/ui/kept-view.tsx).
it.each([
  ...screens,
  '/emergency',
  '/held',
  '/reads',
  '/rank-unlocked?days=60&ranks=white-mage',
] satisfies Href[])('keeps the round views of %s', async (url) => {
  await launch(await newPhone(), url);
  expect(roundViewsNotKept()).toEqual([]);
});

// The buttons that are only an icon, on every screen that has one. The filter, which is not there in
// these tests, has the header of the others.
it.each([
  ...screens.filter((url) => url !== '/' && url !== '/settings' && url !== '/filter'),
  '/emergency',
  '/reads',
  '/reason',
  '/plan',
  '/rank-unlocked?days=60&ranks=white-mage',
] satisfies Href[])('gives the icon buttons of %s 48 points inside their scroll', async (url) => {
  await launch(await newPhone(), url);
  const { found, small } = smallIconButtons();
  expect(found).toBeGreaterThan(0);
  expect(small).toEqual([]);
});

describe('the urge screen and the ones for any time', () => {
  const titleColor = (text: string | RegExp) =>
    StyleSheet.flatten<TextStyle>(screen.getByText(text).props.style)?.color;

  it.each([
    ['/emergency', /^Breathe, /],
    ['/held', 'You held on.'],
    ['/moment', 'Take a moment'],
    ['/moment-breathing', 'Breathe'],
    ['/moment-puzzle', 'Join the wave'],
    ['/moment-senses', 'things you can see'],
    ['/reads', "It isn't set in stone"],
  ] as const)('is dark in both themes, and the system bars with it, %s', async (url, title) => {
    await launch(await newPhone(followsPhone), url);
    expect(titleColor(title)).toBe(themes.dark.colors.text);
    expect(mockApp.darkBars).toBe(true);
    await phoneBecomes('dark');
    await phoneBecomes('light');
    expect(titleColor(title)).toBe(themes.dark.colors.text);
    expect(mockApp.darkBars).toBe(true);
  });

  // What shows around the screen while it comes, over a light one.
  it.each([
    ['/emergency', 'Close'],
    ['/held', 'Back to home'],
    ['/moment', 'Back'],
    ['/moment-breathing', 'Close'],
    ['/moment-puzzle', 'Close'],
    ['/moment-senses', 'Close'],
    ['/reads', 'Close'],
  ] as const)('has the dark background behind %s', async (url, name) => {
    await launch(await newPhone(followsPhone), url);
    expect(behind(name)).toBe(themes.dark.colors.background);
  });

  it('gives the bars back to a screen opened over it, and once it is closed', async () => {
    await launch(await newPhone(followsPhone), '/emergency');
    await act(async () => router.push('/note'));
    await pass(1_000);
    expect(mockApp.darkBars).toBe(false);
    await act(async () => router.back());
    await pass(1_000);
    expect(mockApp.darkBars).toBe(true);
    await act(async () => router.back());
    await pass(1_000);
    expect(mockApp.darkBars).toBe(false);
  });
});

describe('the screen of a yearly seal', () => {
  // Its secondary text, which no other theme has: its background is also the violet of the mark.
  const isViolet = () => picture().includes(seal.colors.textSecondary);

  it('is violet in both themes, with dark icons in the system bars', async () => {
    await launch(await newPhone(followsPhone), '/rank-unlocked?days=730&seal=2', 'dark');
    expect(isViolet()).toBe(true);
    expect(mockApp.darkBars).toBe(false);
    await phoneBecomes('light');
    expect(isViolet()).toBe(true);
    expect(mockApp.darkBars).toBe(false);
  });

  // What shows around the screen while it slides in.
  it('has the violet behind it, and a new rank the background of the theme', async () => {
    await launch(await newPhone(followsPhone), '/rank-unlocked?days=730&seal=2', 'dark');
    expect(behind('Continue')).toBe(seal.colors.background);
    await launch(await newPhone(followsPhone), '/rank-unlocked?days=60&ranks=white-mage', 'dark');
    expect(behind('Continue')).toBe(themes.dark.colors.background);
  });

  it('gives the bars back once it is closed', async () => {
    await launch(await newPhone(followsPhone), '/rank-unlocked?days=730&seal=2', 'dark');
    await press('Continue');
    await pass(1_000);
    expect(isViolet()).toBe(false);
    expect(mockApp.darkBars).toBe(true);
  });

  it('leaves a new rank in the theme of the app', async () => {
    await launch(await newPhone(followsPhone), '/rank-unlocked?days=800&ranks=free-soul&seal=2');
    expect(coloredIn('light')).toBe(true);
    expect(isViolet()).toBe(false);
  });
});

describe('the welcome screen', () => {
  const colorOf = (text: string | RegExp) =>
    StyleSheet.flatten<TextStyle>(screen.getByText(text).props.style)?.color;

  it('is on the violet of the mark in both themes, and the next step is not', async () => {
    const phone = createFakeStorage();
    const storage = unwrap(await openStorage(phone.deps));
    unwrap(await followsPhone(storage));
    await storage.close();
    await launch(phone, '/', 'dark');
    expect(colorOf(/^No account/)).toBe(violet.colors.textSecondary);
    expect(picture()).toContain(violet.colors.background);
    expect(mockApp.darkBars).toBe(false);
    await phoneBecomes('light');
    expect(colorOf(/^No account/)).toBe(violet.colors.textSecondary);
    expect(mockApp.darkBars).toBe(false);

    await phoneBecomes('dark');
    await press('Start');
    expect(coloredIn('dark')).toBe(true);
    expect(mockApp.darkBars).toBe(true);
  });
});

it('keeps a note being written, and its screen, at sunset', async () => {
  await launch(await newPhone(followsPhone), '/note');
  const field = screen.getByLabelText('Note text');
  await fireEvent.changeText(field, 'A long day');
  await phoneBecomes('dark');
  expect(coloredIn('dark')).toBe(true);
  expect(screen.getByDisplayValue('A long day')).toBeOnTheScreen();
});

describe('the setting', () => {
  async function openAppearance() {
    await press('Appearance');
    await pass(1_000);
  }
  async function leaveAppearance() {
    await act(async () => router.back());
    await pass(1_000);
  }

  it('is dark until one is chosen, whatever the phone does', async () => {
    await launch(await newPhone(), '/settings');
    expect(screen.getByRole('button', { name: 'Appearance, Dark' })).toBeOnTheScreen();
    expect(coloredIn('dark')).toBe(true);
    expect(fakePhoneTheme.asked()).toBe('dark');
    await phoneBecomes('dark');
    await phoneBecomes('light');
    expect(coloredIn('dark')).toBe(true);
    await openAppearance();
    const [first, second, third] = screen.getAllByRole('radio');
    expect(first).toHaveTextContent('Dark');
    expect(second).toHaveTextContent('Light');
    expect(third).toHaveTextContent('Same as phone');
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
  });

  it('names the choice, stores it, and applies it at once', async () => {
    const phone = await newPhone();
    await launch(phone, '/settings', 'dark');
    await openAppearance();
    await press('Light');

    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
    expect(coloredIn('light')).toBe(true);
    expect(fakePhoneTheme.asked()).toBe('light');
    await leaveAppearance();
    expect(screen.getByRole('button', { name: 'Appearance, Light' })).toBeOnTheScreen();

    await launch(phone, '/settings', 'dark');
    expect(coloredIn('light')).toBe(true);
    await phoneBecomes('light');
    await phoneBecomes('dark');
    expect(coloredIn('light')).toBe(true);
  });

  it('follows the phone once "Same as phone" is chosen, after a restart too', async () => {
    const phone = await newPhone();
    await launch(phone, '/settings');
    await openAppearance();
    await press('Same as phone');
    expect(coloredIn('light')).toBe(true);
    await phoneBecomes('dark');
    expect(coloredIn('dark')).toBe(true);

    await launch(phone, '/settings');
    expect(screen.getByRole('button', { name: 'Appearance, Same as phone' })).toBeOnTheScreen();
    expect(coloredIn('light')).toBe(true);
    await phoneBecomes('dark');
    expect(coloredIn('dark')).toBe(true);
  });

  it('keeps the theme and says so when the choice cannot be stored', async () => {
    const phone = await newPhone();
    await launch(phone, '/settings');
    await openAppearance();
    const raw = await phone.rawDatabase();
    await raw.exec('ALTER TABLE setting RENAME TO setting_gone');
    await raw.close();
    await press('Light');

    expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Light' })).not.toBeChecked();
    expect(coloredIn('dark')).toBe(true);
  });

  it('is dark when the stored theme is unknown', async () => {
    await launch(await newPhone((storage) => storage.settings.saveTheme('sepia')), '/settings');
    expect(screen.getByRole('button', { name: 'Appearance, Dark' })).toBeOnTheScreen();
    expect(coloredIn('dark')).toBe(true);
  });

  it('is applied before the splash screen goes away', async () => {
    const askedAtHide: string[] = [];
    jest.mocked(SplashScreen.hideAsync).mockImplementation(async () => {
      askedAtHide.push(fakePhoneTheme.asked());
    });
    await launch(await newPhone((storage) => storage.settings.saveTheme('light')), '/', 'dark');
    expect(askedAtHide[0]).toBe('light');
  });

  it('goes back to dark once everything is erased', async () => {
    await launch(await newPhone((storage) => storage.settings.saveTheme('light')), '/erase');
    expect(coloredIn('light')).toBe(true);
    await press('Erase your data');
    await press('Erase everything');
    await pass(10_000);
    // The welcome screen is violet in both themes, so the theme shows on the next one.
    await press('Start');
    expect(coloredIn('dark')).toBe(true);
    expect(fakePhoneTheme.asked()).toBe('dark');
  });

  it('is not known in safe mode, which is dark, and is applied once storage opens', async () => {
    mockApp.launchMode = 'safe-mode';
    await launch(await newPhone((storage) => storage.settings.saveTheme('light')));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(coloredIn('dark')).toBe(true);
    expect(mockApp.darkBars).toBe(true);
    await press('Try again');
    await pass(1_000);
    expect(coloredIn('light')).toBe(true);
    expect(mockApp.darkBars).toBe(false);
  });

  // This screen comes before storage opens again, on an iPhone.
  it("is dark when the erase leaves Apple's filter", async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    mockApp.eraseFilter = async () => {
      throw new Error('test');
    };
    await launch(await newPhone((storage) => storage.settings.saveTheme('light')), '/erase');
    expect(coloredIn('light')).toBe(true);
    await press('Erase your data');
    await press('Erase everything');
    await pass(10_000);
    expect(screen.getByText('Your data has been erased')).toBeOnTheScreen();
    expect(coloredIn('dark')).toBe(true);
  });

  it('names no choice that could not be read, and reads again on the next visit', async () => {
    const phone = await newPhone(async (storage) => {
      unwrap(await storage.settings.saveTheme('light'));
      unwrap(await storage.settings.saveLanguage('en'));
    });
    await launch(phone);
    const raw = await phone.rawDatabase();
    await raw.exec('ALTER TABLE setting RENAME TO setting_gone');
    await act(async () => router.push('/settings'));
    await pass(1_000);
    expect(screen.getByRole('button', { name: 'Appearance' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Language' })).toBeOnTheScreen();

    await raw.exec('ALTER TABLE setting_gone RENAME TO setting');
    await raw.close();
    await act(async () => router.push('/about'));
    await pass(1_000);
    await act(async () => router.back());
    await pass(1_000);
    expect(screen.getByRole('button', { name: 'Appearance, Light' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Language, English' })).toBeOnTheScreen();
  });
});

describe('with the lock on', () => {
  const isLocked = () => screen.queryByRole('button', { name: 'Enter passcode' }) !== null;
  const textColor = (text: string) =>
    StyleSheet.flatten<TextStyle>(screen.getByText(text).props.style)?.color;

  async function lockedPhone() {
    mockApp.security = { kind: 'passcode' };
    return newPhone(async (storage) => {
      unwrap(await storage.settings.saveTheme(PHONE_THEME));
      unwrap(await storage.lock.saveSettings({ enabled: true, delay: 0 }));
    });
  }

  // Of the closest view around a text that has one.
  function backgroundUnder(text: string) {
    let host = screen.getByText(text, { includeHiddenElements: true }).parent;
    const colorOf = () => StyleSheet.flatten<ViewStyle>(host?.props.style)?.backgroundColor;
    while (host !== null && colorOf() === undefined) host = host.parent;
    return colorOf();
  }

  it('stays locked when the phone changes theme, violet in both, and shows nothing behind', async () => {
    await launch(await lockedPhone());
    for (const theme of ['light', 'dark', 'light'] as const) {
      await phoneBecomes(theme);
      expect(isLocked()).toBe(true);
      expect(backgroundUnder('Locked')).toBe(violet.colors.background);
      expect(textColor('Locked')).toBe(violet.colors.text);
      expect(mockApp.darkBars).toBe(false);
    }
  });

  it('has dark icons in the system bars over a dark app, on the lock and on its cover only', async () => {
    await launch(await lockedPhone(), '/', 'dark');
    expect(mockApp.darkBars).toBe(false);
    await press('Enter passcode');
    expect(isLocked()).toBe(false);
    expect(mockApp.darkBars).toBe(true);

    await become('background');
    await pass(0);
    expect(backgroundUnder('Locked')).toBe(violet.colors.background);
    expect(mockApp.darkBars).toBe(false);
    await pass(MS_PER_HOUR);
    await become('active');
    await pass(0);
    expect(isLocked()).toBe(true);
    expect(mockApp.darkBars).toBe(false);
    await press('Enter passcode');
    expect(mockApp.darkBars).toBe(true);
  });

  it('gives the help opened from it the theme of the app', async () => {
    await launch(await lockedPhone(), '/', 'dark');
    await fireEvent.press(screen.getByRole('button', { name: /^Need help/ }));
    await pass(1_000);
    expect(isLocked()).toBe(false);
    expect(coloredIn('dark')).toBe(true);
    expect(mockApp.darkBars).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await pass(1_000);
    expect(isLocked()).toBe(true);
    expect(mockApp.darkBars).toBe(false);
  });

  it('takes the system bars back from the urge screen while it is locked', async () => {
    await launch(await lockedPhone());
    await fireEvent.press(screen.getByRole('button', { name: 'Enter passcode' }));
    await pass(0);
    await act(async () => router.push('/emergency'));
    await pass(1_000);
    expect(mockApp.darkBars).toBe(true);

    await become('background');
    await pass(MS_PER_HOUR);
    await become('active');
    await pass(0);
    expect(isLocked()).toBe(true);
    expect(mockApp.darkBars).toBe(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Enter passcode' }));
    await pass(0);
    expect(isLocked()).toBe(false);
    expect(mockApp.darkBars).toBe(true);
  });

  it('locks as usual when the phone changes theme in the background', async () => {
    await launch(await lockedPhone());
    await fireEvent.press(screen.getByRole('button', { name: 'Enter passcode' }));
    await pass(0);
    expect(isLocked()).toBe(false);

    await become('background');
    await phoneBecomes('dark');
    await pass(MS_PER_HOUR);
    await become('active');
    await pass(0);
    expect(isLocked()).toBe(true);
    await phoneBecomes('light');
    expect(isLocked()).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Enter passcode' }));
    await pass(0);
    expect(coloredIn('light')).toBe(true);
  });
});
