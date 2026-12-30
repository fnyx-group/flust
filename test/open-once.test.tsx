import fs from 'node:fs';

import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import {
  AppState,
  Dimensions,
  Linking,
  Platform,
  StyleSheet,
  TextInput,
  type TextStyle,
} from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import type { StorageService } from '@/data/storage-service';
import { RANKS } from '@/domain/ranks';
import { localDayNumber } from '@/domain/local-time';
import { MS_PER_DAY } from '@/domain/time';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { createEraseSteps } from '@/lib/erase-steps';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';
import { bottomOf, heightOf } from './heights';
import { seedJourney } from './seed';
import { touch } from './touch';

// Two taps on each button and link that shows as a screen opens, for every screen of the real app:
// none may open two screens. What is inside a sheet, the choices and the switches are not tapped. A
// new screen is in src/app, so it is checked without a change here. Then the taps that come a moment
// later, on what the first one has opened, closed or changed, and what every screen shares: the height
// of its title, and the least size of what is tapped.

const mockApp: { service: StorageService | null } = { service: null };
const mockSteps = createEraseSteps();
const mockFilter = { on: true };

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
      running: mockFilter.on,
      enabled: mockFilter.on,
      stopReason: null,
      youtubeStrict: false,
      strictPrivateDns: false,
      otherVpn: false,
      silence: null,
      alwaysOn: null,
      lockdown: null,
      pausedIfUnused: null,
    }),
    takePlace: async () => true,
    requestConsent: async () => true,
    start: async () => {
      mockFilter.on = true;
      return true;
    },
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
jest.mock('@expo-google-fonts/inter-tight/400Regular', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/500Medium', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/600SemiBold', () => ({}));
jest.mock('@expo-google-fonts/inter-tight/700Bold', () => ({}));

const { createStorageService } =
  jest.requireActual<typeof import('@/data/storage-service')>('@/data/storage-service');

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
  '/settings': [
    '/trusted-person',
    '/reminders',
    '/language',
    '/appearance',
    '/data',
    '/about',
    '/help',
  ],
  '/help': ['/trusted-person'],
  '/data': ['/backup', '/restore', '/export', '/erase'],
  '/about': ['/licenses', '/error-report'],
  '/filter': ['/licenses'],
  '/reasons-and-plans': ['/reason', '/plan'],
  '/emergency': ['/note', '/help', '/lapse', '/held'],
};

const routes = ['src/app', 'src/app/(tabs)']
  .flatMap((folder) => fs.readdirSync(folder))
  .filter((file) => /^[a-z-]+\.tsx$/.test(file))
  .map((file) => `/${file.replace(/(index)?\.tsx$/, '')}`);

beforeEach(() => {
  running = false;
  mockFilter.on = true;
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
  await tapTwice(screen.getByRole('button', { name: 'Save' }));
  expect(app.getPathname()).toBe('/');
  const thanks = screen.getByText("It's good that you logged it.");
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
    expect(app.getPathname()).toBe('/held');
    expect(await outcomes(phone)).toEqual(['held']);
    await tapTwice(button('Back to home'));
    expect(app.getPathname()).toBe('/');
    expect(await outcomes(phone)).toEqual(['held']);
  });

  // The back button of Android and the swipe of iOS.
  it('goes home from the calm screen with a back, and not to the urge screen', async () => {
    const phone = await phoneWith(true);
    const app = await launch(phone, '/');
    const home = openScreens(app);
    await tapTwice(button('I have an urge'));
    await tapTwice(button('I held on'));
    expect(app.getPathname()).toBe('/held');
    expect(openScreens(app)).toBe(home + 1);
    await act(async () => router.back());
    await pass(1_000);
    expect(app.getPathname()).toBe('/');
    expect(openScreens(app)).toBe(home);
    expect(await outcomes(phone)).toEqual(['held']);
  });

  it('takes the first of its two exits: a lapse, which then ends the visit', async () => {
    const phone = await phoneWith(true);
    const app = await launch(phone, '/emergency');
    await tapTogether(button('I had a lapse'), button('I held on'));
    expect(app.getPathname()).toBe('/lapse');
    await tapTwice(button('Save'));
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

describe('a second tap, 200 ms after the first', () => {
  const button = (name: string | RegExp) => screen.getByRole('button', { name });
  const title = (name: string) => screen.getByRole('header', { name });
  const tap = async (name: string | RegExp) => {
    await touch(button(name));
    await pass(200);
  };
  // Long enough to read what has come.
  const read = () => pass(400);
  const rows = async (phone: Phone, table: string) => {
    const raw = await phone.rawDatabase();
    const all = await raw.all(`SELECT * FROM ${table}`);
    await raw.close();
    return all;
  };

  it('answers no step of the onboarding for the person', async () => {
    mockFilter.on = false;
    const phone = await phoneWith(false);
    const app = await launch(phone, '/');
    for (const [first, second, next] of [
      ['Start', 'Continue', 'Why are you quitting?'],
      ['Continue', 'Continue', 'When is it hardest?'],
      ['Continue', 'Continue', 'Your first plan'],
      ['Continue', 'Not now', 'A filter for the whole phone'],
      ['Not now', 'Start', 'When do you start?'],
    ] as const) {
      await tap(first);
      expect(title(next)).toBeOnTheScreen();
      await tap(second);
      await read();
      expect(title(next)).toBeOnTheScreen();
    }
    expect(await rows(phone, 'journey')).toEqual([]);
    await tap('Start');
    await read();
    expect(app.getPathname()).toBe('/');
    expect(await rows(phone, 'journey')).toHaveLength(1);
  });

  it('stays on the step of the filter once it is on', async () => {
    mockFilter.on = false;
    await launch(await phoneWith(false), '/');
    for (const name of ['Start', 'Continue', 'Continue', 'Continue']) {
      await tap(name);
      await read();
    }
    await tap('Accept and turn on');
    await tap('Continue');
    await read();
    expect(title('A filter for the whole phone')).toBeOnTheScreen();
    await tap('Continue');
    expect(title('When do you start?')).toBeOnTheScreen();
  });

  it('skips no step on the way back either', async () => {
    await launch(await phoneWith(false), '/');
    for (const name of ['Start', 'Continue', 'Continue']) {
      await tap(name);
      await read();
    }
    await tap('Back');
    await tap('Back');
    await read();
    expect(title('When is it hardest?')).toBeOnTheScreen();
  });

  it('removes nothing through the sheet that asks, and closes nothing under it', async () => {
    const phone = await phoneWith(true);
    const app = await launch(phone, '/reasons-and-plans');
    await tap(/Sleep better/);
    await read();
    await tap('Remove this reason');
    await tap('Remove');
    await read();
    expect(await rows(phone, 'reason')).toHaveLength(1);
    // The sheet closes over the buttons of the screen.
    await tap('Cancel');
    await tap('Remove this reason');
    await read();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    await tap('Remove this reason');
    await read();
    await tap('Remove');
    await read();
    expect(app.getPathname()).toBe('/reasons-and-plans');
    expect(await rows(phone, 'reason')).toEqual([]);
  });

  it('closes the help and not the urge screen under it', async () => {
    const app = await launch(await phoneWith(true), '/emergency');
    await act(async () => router.push('/help'));
    await pass(1_000);
    await tap('Back');
    await tap('Close');
    await read();
    expect(app.getPathname()).toBe('/emergency');
    await tap('Close');
    expect(app.getPathname()).toBe('/');
  });

  it('opens the urge screen, then no help over it', async () => {
    const app = await launch(await phoneWith(true), '/');
    await tap('I have an urge');
    await tap(/Talk to someone/);
    await read();
    expect(app.getPathname()).toBe('/emergency');
  });

  it('calls no number of the help that has just opened, then calls half a second after', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockClear();
    const app = await launch(await phoneWith(true), '/emergency');
    await tap(/Talk to someone/);
    expect(app.getPathname()).toBe('/help');
    const number = () => screen.getAllByRole('button', { name: /^Call / })[0];
    const first = number();
    if (first === undefined) throw new Error('The help has no number.');
    await touch(first);
    expect(open).not.toHaveBeenCalled();
    await pass(250);
    await touch(number() ?? first);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('logs no lapse from the screen that asks about it', async () => {
    const phone = await phoneWith(true);
    const app = await launch(phone, '/emergency');
    await tap('I had a lapse');
    await tap('Save');
    await read();
    expect(app.getPathname()).toBe('/lapse');
    expect(await rows(phone, 'lapse')).toEqual([]);
    await tap('Save');
    expect(app.getPathname()).toBe('/');
    expect(await rows(phone, 'lapse')).toHaveLength(1);
  });

  it('opens no lapse screen where the undo of a lapse was', async () => {
    const phone = await phoneWith(true);
    const app = await launch(phone, '/');
    for (const name of ['I had a lapse', 'Save']) {
      await tap(name);
      await read();
    }
    await tap('Undo the lapse you logged');
    expect(await rows(phone, 'lapse')).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Undo the lapse you logged' })).toBeNull();
    await tap('I had a lapse');
    await read();
    expect(app.getPathname()).toBe('/');
  });

  it('opens nothing from the tab that a row of home has opened', async () => {
    const app = await launch(await phoneWith(true), '/');
    await tap(/^River, /);
    expect(app.getPathname()).toBe('/journey');
    await tap(/^Statistics/);
    await read();
    expect(app.getPathname()).toBe('/journey');
  });

  it('opens nothing where the card after low moods was', async () => {
    const phone = await phoneWith(true);
    const storage = unwrap(await openStorage(phone.deps));
    for (const back of [2, 1, 0]) {
      const answers = { mood: 1, urge: 'none', context: [], note: null } as const;
      const at = NOW - back * MS_PER_DAY;
      unwrap(await storage.checkIns.save(localDayNumber(at, deviceOffsetAt), at, answers));
    }
    await storage.close();
    const app = await launch(phone, '/');
    await tap('Hide for today');
    expect(screen.queryByRole('button', { name: 'Help numbers' })).toBeNull();
    // The counter has come up under the finger.
    await tap(/^Current streak/);
    await read();
    expect(app.getPathname()).toBe('/');
  });

  it('changes tab as fast as the person does', async () => {
    const app = await launch(await phoneWith(true), '/');
    await touch(screen.getByRole('button', { name: 'Journal' }));
    await pass(100);
    await touch(screen.getByRole('button', { name: 'Settings' }));
    await pass(100);
    expect(app.getPathname()).toBe('/settings');
  });

  // TalkBack presses the control itself, without a touch. VoiceOver has the touch of a finger.
  it('never holds back TalkBack', async () => {
    const app = await launch(await phoneWith(true), '/emergency');
    await fireEvent.press(button(/Talk to someone/));
    await pass(200);
    await fireEvent.press(button('Back'));
    await pass(200);
    expect(app.getPathname()).toBe('/emergency');
  });
});

describe('from one screen to another', () => {
  const WIDTH = 390;
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  beforeEach(() => {
    const window = { width: WIDTH, height: 844, scale: 2, fontScale: 1 };
    Dimensions.set({ window, screen: window });
  });
  afterEach(async () => {
    await screen.unmount();
    Dimensions.set(initial);
  });

  const styleOf = ({ props }: Button) => StyleSheet.flatten<TextStyle>(props.style as TextStyle);

  // The first screens have a step in figures over their title, and the tabs no back button.
  const pushed = fs
    .readdirSync('src/app')
    .filter((file) => /^[a-z-]+\.tsx$/.test(file) && file !== 'onboarding.tsx')
    .map((file) => `/${file.replace('.tsx', '')}`);

  it('keeps the title at the same height', async () => {
    const phone = await phoneWith(true);
    const tops: Record<string, number> = {};
    for (const route of pushed) {
      await launch(phone, WITH_PARAMS[route] ?? route);
      const [title] = screen.queryAllByRole('header');
      const [back] = screen.queryAllByRole('button', { name: 'Back' });
      if (title === undefined || back === undefined) continue;
      if (styleOf(title)?.fontSize !== 34) continue;
      // From the smallest view that holds both.
      let column = title;
      while (!within(column).queryAllByRole('button').includes(back)) {
        if (column.parent === null) throw new Error(`No header on ${route}.`);
        column = column.parent;
      }
      const height = heightOf(title, WIDTH, 1);
      tops[route] =
        bottomOf(title, column, WIDTH, 1) - height - Number(styleOf(column)?.paddingTop ?? 0);
    }
    expect(Object.keys(tops).length).toBeGreaterThan(15);
    expect(Object.entries(tops).filter(([, top]) => top !== 50)).toEqual([]);
  });

  // A day of a calendar has 44 points, so that seven of them fit a small screen, and the tag of a
  // header reaches 48 with its hit slop.
  it('has nothing to tap under 48 points', async () => {
    const small = new Set<string>();
    for (const route of routes) {
      await launch(await phoneWith(route !== '/onboarding'), WITH_PARAMS[route] ?? route);
      const roles = ['button', 'link', 'checkbox', 'radio', 'switch'] as const;
      for (const control of roles.flatMap((role) => screen.queryAllByRole(role))) {
        const { hitSlop } = control.props as { hitSlop?: number };
        const height = heightOf(control, WIDTH, 1) + 2 * (hitSlop ?? 0);
        if (height < 48) small.add(`${route} ${JSON.stringify(control.toJSON())} ${height}`);
      }
    }
    expect([...small]).toEqual([]);
  });
});
