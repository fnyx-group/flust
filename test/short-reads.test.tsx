import { router } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import {
  AccessibilityInfo,
  AppState,
  Dimensions,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  type ScrollViewInstance,
  type ViewStyle,
} from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import type { StorageService } from '@/data/storage-service';
import { i18n } from '@/lib/i18n';
import { createEraseSteps } from '@/lib/erase-steps';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';
import { seedJourney } from './seed';
import { touch } from './touch';

// "Short reads", from the journey tab, over the whole app: its real routes, gates and database
// (docs/decisions/0076-short-texts.md).

const mockApp: { service: StorageService | null } = { service: null };
const mockSteps = createEraseSteps();
const mockSecurity = { kind: 'none' };
const mockRegion = { code: 'US' };

const mockAwake = jest.fn(async () => undefined);
const mockRecord = jest.fn(async () => undefined);
const mockReplace = jest.fn(async () => undefined);

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: () => mockAwake(),
  deactivateKeepAwake: async () => undefined,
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
jest.mock('@/features/help/device-region', () => ({ deviceRegion: () => mockRegion.code }));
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

const TITLES = [
  "It isn't set in stone",
  'Forget about perfection',
  'An urge passes',
  "Seeing a therapist isn't taboo",
] as const;
const FRANCE = 'Where to go in France';
const WIDTH = 390;

async function open(phone: Phone) {
  await launch(phone);
  await act(async () => router.navigate('/journey'));
  await pass();
  await press('Short reads');
}

const pager = () => screen.getByTestId('reads');
const laidOut = (width: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width, height } },
});
// The page of each text: what the content of the pager holds.
const pages = () =>
  TITLES.map((title) => {
    let view = screen.getByRole('header', { name: title, includeHiddenElements: true });
    while (view.parent?.parent && view.parent.parent.props.testID !== 'reads') view = view.parent;
    return view;
  });
// Where the pager was sent, and whether it slides there.
const scrollTo = jest.spyOn(ScrollView.prototype as ScrollViewInstance, 'scrollTo');
const sent = () => scrollTo.mock.calls.map(([to]) => to);
const scrolled = (x: number) => ({ nativeEvent: { contentOffset: { x, y: 0 } } });
async function swipeTo(page: number) {
  await fireEvent(pager(), 'scrollBeginDrag', scrolled(0));
  await fireEvent.scroll(pager(), scrolled(page * WIDTH));
  await fireEvent(pager(), 'momentumScrollEnd', scrolled(page * WIDTH));
  await pass();
}

// What a screen reader finds.
function expectText(page: number) {
  const headers = screen.getAllByRole('header').map(({ props }) => props.accessibilityLabel);
  expect(headers).toEqual([TITLES[page]]);
  expect(screen.getByText(`${page + 1} of 4`)).toHaveProp(
    'accessibilityLabel',
    `Text ${page + 1} of 4`,
  );
  // iOS reads the first of the two, Android the second.
  pages().forEach(({ props }, index) =>
    expect(props).toMatchObject({
      accessibilityElementsHidden: index !== page,
      importantForAccessibility: index === page ? 'auto' : 'no-hide-descendants',
    }),
  );
}

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
function sized(width: number, height: number, fontScale: number) {
  const window = { width, height, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  jest.replaceProperty(Platform, 'OS', 'android');
  Object.assign(TextInput.prototype, { setSelection: () => undefined });
  for (const mock of [mockAwake, mockRecord, mockReplace]) mock.mockClear();
  scrollTo.mockClear();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  mockSecurity.kind = 'none';
  mockRegion.code = 'US';
  sized(WIDTH, 844, 1);
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    const heard = listener as (state: string) => void;
    listeners.push(heard);
    return { remove: () => void (listeners = listeners.filter((other) => other !== heard)) };
  });
});
afterEach(async () => {
  Dimensions.set(initial);
  await i18n.changeLanguage('en');
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('goes through the four texts with its button alone, then closes', async () => {
  await open(await phoneWith());
  expect(app.getPathname()).toBe('/reads');
  for (const page of [0, 1, 2]) {
    expectText(page);
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    await press('Next');
  }
  expectText(3);
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  await press('Done');
  expect(app.getPathname()).toBe('/journey');
});

it('turns with a swipe, both ways', async () => {
  await open(await phoneWith());
  for (const page of [1, 2, 3, 2, 0]) {
    await swipeTo(page);
    expectText(page);
  }
  // A swipe that does not go half of the way comes back.
  await fireEvent.scroll(pager(), scrolled(0.4 * WIDTH));
  expectText(0);
});

it('stops at each page, and slides to the one that the button asks for', async () => {
  await open(await phoneWith());
  expect(pager().props).toMatchObject({ horizontal: true, pagingEnabled: true });
  expect(sent()).toEqual([]);
  for (const page of [1, 2, 3]) {
    await press('Next');
    expect(sent()).toHaveLength(page);
    expect(sent().at(-1)).toEqual({ x: page * WIDTH, animated: true });
    await fireEvent.scroll(pager(), scrolled(page * WIDTH));
  }
});

it('changes the page without sliding with Reduce Motion on', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await open(await phoneWith());
  await press('Next');
  expect(sent()).toEqual([{ x: WIDTH, animated: false }]);
});

it('shows the text where the pages stop, when they slide no further', async () => {
  await open(await phoneWith());
  await press('Next');
  await fireEvent.scroll(pager(), scrolled(0.3 * WIDTH));
  expectText(1);
  await fireEvent(pager(), 'momentumScrollEnd', scrolled(0));
  expectText(0);
});

it('shows the text that was asked for while the pages still slide, and never one before it', async () => {
  await open(await phoneWith());
  await swipeTo(1);
  await press('Next');
  for (const x of [1.1, 1.4, 1.8, 2]) {
    await fireEvent.scroll(pager(), scrolled(x * WIDTH));
    expectText(2);
  }
});

it('follows a finger that takes the pages back while they slide', async () => {
  await open(await phoneWith());
  await press('Next');
  await fireEvent.scroll(pager(), scrolled(0.3 * WIDTH));
  await fireEvent(pager(), 'scrollBeginDrag', scrolled(0.3 * WIDTH));
  await fireEvent.scroll(pager(), scrolled(0.3 * WIDTH));
  expectText(0);
});

it('does not close for the second tap of a double tap on the button of the third text', async () => {
  await open(await phoneWith());
  await swipeTo(2);
  await touch(button('Next'));
  await pass(200);
  await touch(button('Done'));
  await pass();
  expectText(3);
  await touch(button('Done'));
  await pass();
  expect(app.getPathname()).toBe('/journey');
});

it('opens and closes what is known under a text', async () => {
  await open(await phoneWith());
  const row = () => button('What we know');
  expect(row()).toBeCollapsed();
  expect(screen.queryByText(/none of them tested flust/)).toBeNull();
  await press('What we know');
  expect(row()).toBeExpanded();
  expect(screen.getByText(/none of them tested flust/)).toBeOnTheScreen();
  await press('What we know');
  expect(row()).toBeCollapsed();
});

it.each([
  ['US', false],
  ['CA', false],
  ['FR', true],
  ['RE', true],
])('says where to go in France on a phone set to %s: %s', async (region, shown) => {
  mockRegion.code = region;
  await open(await phoneWith());
  await swipeTo(3);
  expectText(3);
  expect(screen.queryByRole('button', { name: 'What we know' })).toBeNull();
  if (!shown) {
    expect(screen.queryByText(FRANCE, { includeHiddenElements: true })).toBeNull();
    return;
  }
  await press(FRANCE);
  expect(screen.getByText(/^The CSAPA/)).toBeOnTheScreen();
});

it('records nothing, keeps no screen on, and opens on the first text again', async () => {
  const phone = await phoneWith();
  await open(phone);
  const before = await stored(phone);
  const reminders = mockReplace.mock.calls.length;
  await press('What we know');
  await press('Next');
  await swipeTo(2);
  await pass(60_000);
  await press('Close');
  expect(app.getPathname()).toBe('/journey');
  expect(await stored(phone)).toEqual(before);
  expect(before.urge_event).toEqual([]);
  expect(mockReplace).toHaveBeenCalledTimes(reminders);
  expect(mockRecord).not.toHaveBeenCalled();
  expect(mockAwake).not.toHaveBeenCalled();
  await press('Short reads');
  expectText(0);
  expect(button('What we know')).toBeCollapsed();
});

it('says the place and the title when the text changes, and nothing as it opens', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
  announce.mockClear();
  await open(await phoneWith());
  const said = () => announce.mock.calls.map(([text]) => text);
  expect(said()).toEqual([]);
  await press('Next');
  expect(said()).toEqual(['Text 2 of 4, Forget about perfection']);
  await swipeTo(0);
  expect(said().at(-1)).toBe("Text 1 of 4, It isn't set in stone");
  expect(said()).toHaveLength(2);
});

it('leaves with the back of the system, whatever the text', async () => {
  await open(await phoneWith());
  await swipeTo(2);
  await act(async () => router.back());
  await pass();
  expect(app.getPathname()).toBe('/journey');
});

it('is behind the lock like the rest, and on the same text once unlocked', async () => {
  const phone = await phoneWith({ locked: true });
  mockSecurity.kind = 'passcode';
  await launch(phone);
  await press('Enter passcode');
  await act(async () => router.push('/reads'));
  await pass();
  await swipeTo(1);
  await go('background');
  await go('active');
  expect(screen.queryByText('2 of 4')).toBeNull();
  await press('Enter passcode');
  expectText(1);
});

it('cannot be reached before the onboarding ends', async () => {
  await launch(await phoneWith({ started: false }));
  await act(async () => router.push('/reads'));
  await pass();
  expect(app.getPathname()).toBe('/onboarding');
});

describe('on a screen 320 points wide', () => {
  const waves = () => screen.queryAllByTestId(/^read-wave-/, { includeHiddenElements: true });

  it.each([
    [1, 4],
    [1.3, 4],
    [1.5, 0],
    [2, 0],
  ])('has at a text scale of %s this many waves: %s', async (fontScale, count) => {
    sized(320, 711, fontScale);
    await open(await phoneWith());
    expect(waves()).toHaveLength(count);
  });

  it('scrolls each text, with the button out of it', async () => {
    sized(320, 711, 2);
    await open(await phoneWith());
    for (const title of TITLES) {
      const header = screen.getByRole('header', { name: title });
      const scrolls = [];
      for (let view = header.parent; view !== null; view = view.parent) {
        if (view.type === 'RCTScrollView') scrolls.push(view.props.horizontal === true);
      }
      expect(scrolls).toEqual([false, true]);
      const next = screen.getByRole('button', { name: /^(Next|Done)$/ });
      let above = next.parent;
      while (above !== null && above.type !== 'RCTScrollView') above = above.parent;
      expect(above).toBeNull();
      if (title !== TITLES[3]) await press('Next');
    }
  });
});

describe('when the width of the pager is not the one it opened with', () => {
  const resize = async (width: number) => {
    await act(async () => sized(width, 844, 1));
    await fireEvent(pager(), 'layout', laidOut(width, 600));
  };
  const widths = () =>
    pages().map(({ props }) => StyleSheet.flatten(props.style as ViewStyle)?.width);

  it('has pages as wide as the pager, narrower than the window beside a notch', async () => {
    await open(await phoneWith());
    expect(widths()).toEqual([390, 390, 390, 390]);
    await fireEvent(pager(), 'layout', laidOut(330, 600));
    await fireEvent(pager(), 'contentSizeChange', 4 * 330, 600);
    expect(widths()).toEqual([330, 330, 330, 330]);
    expect(sent()).toEqual([]);
    await fireEvent.scroll(pager(), scrolled(3 * 330));
    expectText(3);
    await fireEvent.scroll(pager(), scrolled(330));
    expectText(1);
    await press('Next');
    expect(sent()).toEqual([{ x: 2 * 330, animated: true }]);
  });

  it('keeps the text in view when it gets wider', async () => {
    await open(await phoneWith());
    await swipeTo(2);
    await resize(600);
    await fireEvent(pager(), 'contentSizeChange', 4 * 600, 600);
    expect(sent()).toEqual([{ x: 2 * 600, animated: false }]);
    await fireEvent.scroll(pager(), scrolled(2 * 600));
    expectText(2);
  });

  // The third text of 600 points starts at 1200, and four of 390 let the scroll go to 1170 at most,
  // where the fourth one starts.
  it.each(['before', 'after'])(
    'keeps it when it gets narrower and the scroll is pushed back, heard %s the new width',
    async (order) => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
      await open(await phoneWith());
      await resize(600);
      await fireEvent(pager(), 'contentSizeChange', 4 * 600, 600);
      await fireEvent.scroll(pager(), scrolled(2 * 600));
      expectText(2);
      announce.mockClear();
      await resize(390);
      if (order === 'before') await fireEvent.scroll(pager(), scrolled(3 * 390));
      expectText(2);
      await fireEvent(pager(), 'contentSizeChange', 4 * 390, 600);
      if (order === 'after') await fireEvent.scroll(pager(), scrolled(3 * 390));
      expectText(2);
      expect(sent()).toEqual([{ x: 2 * 390, animated: false }]);
      await fireEvent.scroll(pager(), scrolled(2 * 390));
      expectText(2);
      expect(announce).not.toHaveBeenCalled();
      // A screen reader scrolls without a finger on the pager.
      await fireEvent.scroll(pager(), scrolled(3 * 390));
      expectText(3);
    },
  );

  it('still turns the pages after the last text was pushed back to its own place', async () => {
    await open(await phoneWith());
    await resize(600);
    await fireEvent(pager(), 'contentSizeChange', 4 * 600, 600);
    await fireEvent.scroll(pager(), scrolled(3 * 600));
    await resize(390);
    await fireEvent.scroll(pager(), scrolled(3 * 390));
    await fireEvent(pager(), 'contentSizeChange', 4 * 390, 600);
    expect(sent()).toEqual([]);
    expectText(3);
    await fireEvent.scroll(pager(), scrolled(2 * 390));
    expectText(2);
  });
});
