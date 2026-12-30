import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AppState, BackHandler, Dimensions, Platform, TextInput } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import type { StorageService } from '@/data/storage-service';
import { COUNTDOWN_MS } from '@/domain/urge';
import { i18n } from '@/lib/i18n';
import { createEraseSteps } from '@/lib/erase-steps';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';
import { seedJourney } from './seed';

// "Take a moment", from the journey tab, over the whole app: its real routes, gates and database. It is
// no urge visit (docs/decisions/0074-more-ways-through-an-urge.md).

const mockApp: { service: StorageService | null } = { service: null };
const mockSteps = createEraseSteps();
const mockSecurity = { kind: 'none' };

// What the phone was asked to keep on, by tag.
const mockAwake = new Set<string>();
const mockRecord = jest.fn(async () => undefined);
const mockReplace = jest.fn(async () => undefined);

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: async (tag: string) => void mockAwake.add(tag),
  deactivateKeepAwake: async (tag: string) => void mockAwake.delete(tag),
}));
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => Date.now(), setDarkSystemBars: async () => undefined },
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
    record: () => mockRecord(),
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
    replace: () => mockReplace(),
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
type Phone = ReturnType<typeof createFakeStorage>;

let app: Awaited<ReturnType<typeof renderRouter>>;
let listeners: ((state: string) => void)[] = [];

const pass = (ms = 1_000) => act(async () => jest.advanceTimersByTimeAsync(ms));
const go = async (state: string) => {
  await act(async () => [...listeners].forEach((listener) => listener(state)));
  await pass();
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = async (name: string | RegExp) => {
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

const openScreens = () =>
  app.getRouterState()?.routes[0]?.state?.routes.map(({ name }) => name) ?? [];

// Every row of the database, by table.
async function stored(phone: Phone) {
  const raw = await phone.rawDatabase();
  const tables = await raw.all("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
  const rows: Record<string, unknown> = {};
  for (const { name } of tables)
    rows[String(name)] = await raw.all(`SELECT * FROM "${String(name)}"`);
  await raw.close();
  return rows;
}

// The rooms of the flowers and of the puzzle, which are drawn once measured.
async function measure() {
  for (const id of ['flower-room', 'puzzle-room']) {
    for (const room of screen.queryAllByTestId(id)) {
      await fireEvent(room, 'layout', { nativeEvent: { layout: { width: 350, height: 360 } } });
    }
  }
  await pass();
}

async function open(phone: Phone, name?: string | RegExp) {
  await launch(phone);
  await act(async () => router.navigate('/journey'));
  await pass();
  await press('Take a moment');
  await measure();
  if (name === undefined) return;
  await press(name);
  await measure();
}

const PUZZLE = 'Join the wave, A small puzzle';
const SENSES = 'Come back here, With your five senses';
const HUB = ['(tabs)', 'moment'];

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  jest.replaceProperty(Platform, 'OS', 'android');
  Object.assign(TextInput.prototype, { setSelection: () => undefined });
  mockAwake.clear();
  mockRecord.mockClear();
  mockReplace.mockClear();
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

it('offers the breathing first, then two exercises, and not the one that asks for an urge', async () => {
  await open(await phoneWith());
  expect(app.getPathname()).toBe('/moment');
  expect(screen.getByRole('header', { name: 'Take a moment' })).toBeOnTheScreen();
  const names = screen
    .getAllByRole('button')
    .map(({ props }) => props.accessibilityLabel as string | undefined);
  expect(names).toEqual(['Back', 'Breathe', PUZZLE, SENSES]);
  expect(screen.getByLabelText('Breathe').props.accessibilityHint).toBe('Opens a breathing guide');
});

it.each([
  ['Breathe', 'moment-breathing', 'Breathe'],
  [PUZZLE, 'moment-puzzle', 'Join the wave'],
  [SENSES, 'moment-senses', '5 things you can see'],
])('opens "%s", without a countdown nor the exits of an urge', async (name, route, title) => {
  await open(await phoneWith(), name);
  expect(openScreens()).toEqual([...HUB, route]);
  expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
  for (const text of ['I held on', 'I had a lapse', 'Talk to someone', /min left/, /will pass/]) {
    expect(screen.queryByText(text)).toBeNull();
  }
  for (const exit of ['Done', 'Close']) {
    await press(exit);
    expect(openScreens()).toEqual(HUB);
    await press(name);
  }
  await act(async () => router.back());
  await pass();
  expect(openScreens()).toEqual(HUB);
  await press('Back');
  expect(app.getPathname()).toBe('/journey');
});

it('leaves the back of the system to the stack', async () => {
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  await open(await phoneWith());
  listen.mockClear();
  await press(PUZZLE);
  await press('Done');
  await press(SENSES);
  // The exercises of the urge screen take the back button, to go back to their list.
  expect(listen).not.toHaveBeenCalled();
});

it('records nothing: no visit, no trace of what was opened, no reminder, no error', async () => {
  const phone = await phoneWith();
  await open(phone);
  const before = await stored(phone);
  const reminders = mockReplace.mock.calls.length;
  expect(before.urge_event).toEqual([]);
  await press('Breathe');
  await measure();
  await pass(60_000);
  await press('Done');
  await press(PUZZLE);
  await measure();
  await press(/^Row 1, column 1/);
  await press('Done');
  await press(SENSES);
  await press('Ring 1 of 5');
  await press('Skip');
  await press('Done');
  expect(await stored(phone)).toEqual(before);
  expect(mockReplace).toHaveBeenCalledTimes(reminders);
  expect(mockRecord).not.toHaveBeenCalled();
});

it('shares the rhythm with the urge screen', async () => {
  const phone = await phoneWith();
  await open(phone, 'Breathe');
  const rhythm = (name: string) => screen.getByRole('radio', { name });
  expect(rhythm('Long')).toBeChecked();
  expect(screen.getByText('Two breaths in, then a long breath out')).toBeOnTheScreen();
  await fireEvent.press(rhythm('Square'));
  await pass();
  expect(rhythm('Square')).toBeChecked();
  expect(screen.getByText('Four parts of 4 seconds')).toBeOnTheScreen();
  await press('Done');
  await act(async () => router.push('/emergency'));
  await pass();
  expect(button('Rhythm, Square')).toBeOnTheScreen();
});

it('takes the rhythm chosen on the urge screen opened over it', async () => {
  await open(await phoneWith(), 'Breathe');
  await fireEvent.press(screen.getByRole('radio', { name: 'Even' }));
  await pass();
  await act(async () => router.push('/emergency'));
  await pass();
  await press('Rhythm, Even');
  await fireEvent.press(screen.getByRole('radio', { name: /^Square/ }));
  await pass();
  await press('Close');
  expect(openScreens()).toEqual([...HUB, 'moment-breathing']);
  expect(screen.getByRole('radio', { name: 'Square' })).toBeChecked();
  expect(screen.getByText('Four parts of 4 seconds')).toBeOnTheScreen();
});

it('has a place for the line of each rhythm, and reads one', async () => {
  await open(await phoneWith(), 'Breathe');
  const lines = [
    'Two breaths in, then a long breath out',
    'Breathe in for 5 seconds, out for 5 seconds',
    'Four parts of 4 seconds',
  ];
  for (const [index, name] of ['Long', 'Even', 'Square'].entries()) {
    await fireEvent.press(screen.getByRole('radio', { name }));
    await pass();
    expect(lines.filter((line) => screen.queryByText(line) !== null)).toEqual([lines[index]]);
    const places = lines.map((line) => screen.getByText(line, { includeHiddenElements: true }));
    const row = places[0]?.parent;
    // The one that shows is the first of the row, where nothing hides it.
    expect(row?.children[0]).toHaveTextContent(lines[index] ?? '');
    expect(row).toHaveStyle({ flexDirection: 'row', overflow: 'hidden' });
    for (const place of places) expect(place).toHaveStyle({ width: '100%', flexShrink: 0 });
  }
});

describe('the screen of the phone', () => {
  it('sleeps as usual on the first screen, and stays on in what it opens', async () => {
    await open(await phoneWith());
    expect(mockAwake.size).toBe(0);
    for (const name of ['Breathe', PUZZLE, SENSES]) {
      await press(name);
      expect(mockAwake.size).toBe(1);
      await press('Done');
      expect(mockAwake.size).toBe(0);
    }
  });

  it('sleeps after 20 minutes, even with another rhythm meanwhile, and the breathing goes on', async () => {
    await open(await phoneWith(), 'Breathe');
    await pass(COUNTDOWN_MS / 2);
    await fireEvent.press(screen.getByRole('radio', { name: 'Even' }));
    await pass(COUNTDOWN_MS / 2 - 10_000);
    expect(mockAwake.size).toBe(1);
    await pass(10_000);
    expect(mockAwake.size).toBe(0);
    expect(screen.getByLabelText('Breathing guide')).toBeOnTheScreen();
  });

  it('stays on when the urge screen opens over the breathing, and once it is closed', async () => {
    await open(await phoneWith(), 'Breathe');
    await act(async () => router.push('/emergency'));
    await pass();
    expect(mockAwake.size).toBe(1);
    await press('Close');
    expect(openScreens()).toEqual([...HUB, 'moment-breathing']);
    expect(mockAwake.size).toBe(1);
  });
});

it('is behind the lock like the rest, and there once unlocked', async () => {
  const phone = await phoneWith({ locked: true });
  mockSecurity.kind = 'passcode';
  await launch(phone);
  await press('Enter passcode');
  await act(async () => router.push('/moment-breathing'));
  await pass();
  await measure();
  await go('background');
  await go('active');
  expect(screen.queryByLabelText('Breathing guide')).toBeNull();
  expect(mockAwake.size).toBe(0);
  await press('Enter passcode');
  expect(screen.getByLabelText('Breathing guide')).toBeOnTheScreen();
});

it('cannot be reached before the onboarding ends', async () => {
  await launch(await phoneWith({ started: false }));
  await act(async () => router.push('/moment'));
  await pass();
  expect(app.getPathname()).toBe('/onboarding');
});

describe('with large text', () => {
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  afterEach(() => Dimensions.set(initial));

  it.each([
    [1.3, 'row', 2],
    [2, 'column', 0],
  ] as const)('at %s, puts the tiles in a %s, with %s drawings', async (fontScale, way, count) => {
    const window = { width: 360, height: 780, scale: 2, fontScale };
    Dimensions.set({ window, screen: window });
    await open(await phoneWith());
    expect(button(PUZZLE).parent).toHaveStyle({ flexDirection: way });
    const drawn = [PUZZLE, SENSES].filter((name) =>
      JSON.stringify(button(name).toJSON()).includes('RNSVG'),
    );
    expect(drawn).toHaveLength(count);
  });
});
