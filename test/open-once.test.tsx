import fs from 'node:fs';

import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { AppState, Linking, Platform, TextInput } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import type { StorageService } from '@/data/storage-service';
import { RANKS } from '@/domain/ranks';
import { MS_PER_DAY } from '@/domain/time';
import { createEraseSteps } from '@/lib/erase-steps';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';
import { seedJourney } from './seed';

// Two taps on each button and link that shows as a screen opens, for every screen of the real app:
// none may open two screens. What is inside a sheet, the choices and the switches are not tapped. A
// new screen is in src/app, so it is checked without a change here.

const mockApp: { service: StorageService | null } = { service: null };
const mockSteps = createEraseSteps();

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
jest.mock('expo', () => {
  const actual = jest.requireActual<typeof import('expo')>('expo');
  // A phone with the filter, whose chip and row open its screen.
  const filter = {
    getStatus: () => ({
      available: true,
      consent: true,
      running: true,
      enabled: true,
      stopReason: null,
      youtubeStrict: false,
      strictPrivateDns: false,
      otherVpn: false,
      alwaysOn: null,
      pausedIfUnused: null,
    }),
    requestConsent: async () => true,
    start: async () => true,
    stop: async () => true,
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
jest.mock('@expo-google-fonts/ibm-plex-mono/500Medium', () => ({}));
jest.mock('@expo-google-fonts/instrument-serif/400Regular_Italic', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/400Regular', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/500Medium', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/600SemiBold', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/700Bold', () => ({}));

const { createStorageService } =
  jest.requireActual<typeof import('@/data/storage-service')>('@/data/storage-service');

jest.setTimeout(120_000);

const NOW = Date.UTC(2026, 11, 22, 12);
const DAYS = 9;
type Phone = ReturnType<typeof createFakeStorage>;

const pass = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

async function phoneWith(started: boolean): Promise<Phone> {
  const phone = createFakeStorage();
  const storage = unwrap(await openStorage(phone.deps));
  if (started) {
    // Announced already, so that home stays in front.
    const earned = RANKS.filter((rank) => rank.threshold <= DAYS).map((rank) => rank.id);
    unwrap(await storage.ranks.unlock(earned));
    unwrap(
      await storage.journal.create({ at: NOW, day: 20_809, offset: 0 }, {
        title: 'A long walk',
        body: 'By the water.',
      } as Parameters<Storage['journal']['create']>[1]),
    );
    unwrap(await storage.profile.saveReason(null, { kind: 'preset', id: 'sleep' }));
  }
  await storage.close();
  if (started) await seedJourney(phone, journeyOf(NOW - DAYS * MS_PER_DAY));
  return phone;
}

let running = false;

async function launch(phone: Phone, url: string) {
  if (running) await screen.unmount();
  running = true;
  mockApp.service = createStorageService(phone.deps, undefined, mockSteps);
  const app = await renderRouter('./src/app');
  await pass(0);
  if (url !== '/') await act(async () => router.push(url as Href));
  await pass(1_000);
  // Home shows once it is measured.
  for (const node of screen.container.queryAll((one) => 'onLayout' in one.props)) {
    await fireEvent(node, 'layout', {
      persist: () => undefined,
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 600 } },
    });
  }
  await pass(1_000);
  return app;
}

// Every screen of flust is in one stack, over the tabs.
const openScreens = (app: Awaited<ReturnType<typeof launch>>) =>
  app.getRouterState()?.routes[0]?.state?.routes.length ?? 0;

type Button = ReturnType<typeof screen.getByRole>;

// Taps that come before anything is drawn again, as on a busy phone.
const tapTwice = (button: Button) => tapTogether(button, button);

async function tapTogether(...buttons: Button[]) {
  await act(async () => {
    for (const button of buttons) {
      const { onClick } = button.props as { onClick?: (event: object) => void };
      onClick?.({ nativeEvent: {} });
    }
  });
  await pass(1_000);
}

const WITH_PARAMS: Record<string, string> = {
  '/rank-unlocked': '/rank-unlocked?days=60&ranks=white-mage',
};
// What two taps must have opened, so that a screen that shows nothing does not pass.
const OPENS: Record<string, readonly string[]> = {
  '/': ['/lapse', '/check-in', '/emergency', '/filter'],
  '/onboarding': ['/restore'],
  '/journal': ['/note'],
  '/journey': ['/ranks', '/statistics'],
  '/settings': ['/reminders', '/language', '/appearance', '/data', '/about', '/help'],
  '/data': ['/backup', '/restore', '/export', '/erase'],
  '/about': ['/licenses', '/error-report'],
  '/filter': ['/licenses'],
  '/reasons-and-plans': ['/reason', '/plan'],
  '/emergency': ['/note', '/help', '/lapse'],
};

const routes = ['src/app', 'src/app/(tabs)']
  .flatMap((folder) => fs.readdirSync(folder))
  .filter((file) => /^[a-z-]+\.tsx$/.test(file))
  .map((file) => `/${file.replace(/(index)?\.tsx$/, '')}`);

beforeEach(() => {
  running = false;
  jest.useFakeTimers({ now: NOW });
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.spyOn(Linking, 'openURL').mockResolvedValue();
  jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  jest.spyOn(Linking, 'sendIntent').mockResolvedValue();
  Object.assign(TextInput.prototype, { setSelection: () => undefined });
  jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: () => undefined });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it.each(routes)('opens a screen once from %s', async (route) => {
  const buttonsShown = () => [...screen.queryAllByRole('button'), ...screen.queryAllByRole('link')];
  const start = async () =>
    launch(await phoneWith(route !== '/onboarding'), WITH_PARAMS[route] ?? route);
  const opened: string[] = [];
  const twice: string[] = [];
  let app = await start();
  const count = buttonsShown().length;
  for (let index = 0; index < count; index += 1) {
    const before = openScreens(app);
    const path = app.getPathname();
    const button = buttonsShown()[index];
    if (button !== undefined) await tapTwice(button);
    if (openScreens(app) > before + 1) twice.push(app.getPathname());
    // From the start again once the screen has changed.
    if (app.getPathname() === path && buttonsShown().length === count) continue;
    opened.push(app.getPathname());
    app = await start();
  }
  expect(twice).toEqual([]);
  expect(opened).toEqual(expect.arrayContaining([...(OPENS[route] ?? [])]));
});

// The lapse screen itself saves once, whatever the taps (src/features/lapse/lapse-screen.test.tsx).
it('logs one lapse after two taps on its row and a save, and home thanks for it', async () => {
  const phone = await phoneWith(true);
  const app = await launch(phone, '/');
  await tapTwice(screen.getByRole('button', { name: 'I had a lapse' }));
  expect(app.getPathname()).toBe('/lapse');
  await tapTwice(screen.getByRole('button', { name: 'Save and start again' }));
  expect(app.getPathname()).toBe('/');
  const thanks = screen.getByText('Thank you for noting it. Take care of yourself.');
  // Out of the counter that home measures, or the wave would shrink to make room for it.
  let measured = thanks.parent;
  while (measured !== null && typeof measured.props.onLayout !== 'function') {
    measured = measured.parent;
  }
  if (measured === null) throw new Error('Home measures nothing.');
  expect(within(measured).getByRole('button', { name: 'I have an urge' })).toBeOnTheScreen();
  const raw = await phone.rawDatabase();
  expect(await raw.all('SELECT count(*) AS lapses FROM lapse')).toEqual([{ lapses: 1 }]);
  await raw.close();
});

describe('over the urge screen', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const outcomes = async (phone: Phone) => {
    const raw = await phone.rawDatabase();
    const rows = await raw.all('SELECT outcome FROM urge_event');
    await raw.close();
    return rows.map(({ outcome }) => outcome);
  };

  it('closes the help only, for two backs', async () => {
    const app = await launch(await phoneWith(true), '/emergency');
    await act(async () => router.push('/help'));
    await pass(1_000);
    await tapTwice(button('Back'));
    expect(app.getPathname()).toBe('/emergency');
  });

  it('takes the first of its two exits: held', async () => {
    const phone = await phoneWith(true);
    const app = await launch(phone, '/emergency');
    await tapTogether(button('I held on'), button('I had a lapse'));
    expect(app.getPathname()).toBe('/');
    expect(await outcomes(phone)).toEqual(['held']);
  });

  it('takes the first of its two exits: a lapse, which then ends the visit', async () => {
    const phone = await phoneWith(true);
    const app = await launch(phone, '/emergency');
    await tapTogether(button('I had a lapse'), button('I held on'));
    expect(app.getPathname()).toBe('/lapse');
    await tapTwice(button('Save and start again'));
    expect(app.getPathname()).toBe('/');
    expect(await outcomes(phone)).toEqual(['lapse']);
  });

  // The note opens, and the visit goes on under it.
  it('ends the visit as closed after a note and a lapse tapped together', async () => {
    const phone = await phoneWith(true);
    const app = await launch(phone, '/emergency');
    await tapTogether(button('Write'), button('I had a lapse'));
    expect(app.getPathname()).toBe('/note');
    await act(async () => router.back());
    await pass(1_000);
    expect(app.getPathname()).toBe('/emergency');
    await tapTwice(button('Close'));
    expect(app.getPathname()).toBe('/');
    expect(await outcomes(phone)).toEqual(['closed']);
  });
});

it('closes a note that was saved, though back was tapped at the same instant', async () => {
  const app = await launch(await phoneWith(true), '/journal');
  await act(async () => router.push('/note'));
  await pass(1_000);
  await fireEvent.changeText(screen.getByLabelText('Note text'), 'Kept.');
  await tapTogether(
    screen.getByRole('button', { name: 'Save' }),
    screen.getByRole('button', { name: 'Close' }),
  );
  expect(app.getPathname()).toBe('/journal');
  expect(screen.getByText('Kept.')).toBeOnTheScreen();
});
