import { Stack, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import {
  AccessibilityInfo,
  BackHandler,
  Dimensions,
  Linking,
  Platform,
  StyleSheet,
  Text,
  type ViewStyle,
} from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { parseCustomText } from '@/domain/custom-text';
import { err, ok } from '@/domain/result';
import { MS_PER_MINUTE } from '@/domain/time';
import { parseTrustedPerson } from '@/domain/trusted-person';
import { EmergencyScreen } from '@/features/emergency/emergency-screen';
import { HeldScreen } from '@/features/emergency/held-screen';
import { handedOffVisit } from '@/features/emergency/visit-handoff';
import { recordError } from '@/features/errors/report-error';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { maxFontScale, spacing, typography } from '@/ui/theme';
import { titleScale } from '@/ui/title-fit';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { systemBack, withSystemBack } from '@test/system-back';
import { touch } from '@test/touch';

// The urge screen, over the real database and navigation: what stays in place at each size.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/errors/report-error', () => ({
  recordError: jest.fn(async () => undefined),
}));
// The petals, and how many times they came.
const mockPetals = { mounts: 0 };
jest.mock('@/features/emergency/full-petals', () => {
  const { createElement, useEffect } = jest.requireActual<typeof import('react')>('react');
  const { FullPetals } = jest.requireActual<typeof import('@/features/emergency/full-petals')>(
    '@/features/emergency/full-petals',
  );
  return {
    FullPetals: function Counted(props: React.ComponentProps<typeof FullPetals>) {
      useEffect(() => void (mockPetals.mounts += 1), []);
      return createElement(FullPetals, props);
    },
  };
});
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 0 } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const english = createI18n('en');
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const lock = { locked: false } as LockApi;
let storage: Storage;

const pass = (ms = 500) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

// The lapse screen has its own test: here, only what it is given.
function Lapse() {
  const { visit } = useLocalSearchParams<{ visit?: string }>();
  return <Text>{`Visit ${visit}`}</Text>;
}

function Root() {
  return (
    <I18nextProvider i18n={english}>
      <LockContext value={lock}>
        <StorageContext value={storage}>
          <Stack screenOptions={{ headerShown: false }} />
        </StorageContext>
      </LockContext>
    </I18nextProvider>
  );
}

async function open(width: number, height: number, fontScale = 1) {
  const window = { width, height, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
  await renderRouter(
    {
      // The home screen under it, to go back to.
      _layout: { unstable_settings: { anchor: 'index' }, default: Root },
      index: () => null,
      emergency: EmergencyScreen,
      held: HeldScreen,
      note: () => null,
      help: withSystemBack(() => null),
      lapse: Lapse,
    },
    { initialUrl: '/emergency' },
  );
  await pass();
}

function scrolls(name: string): boolean {
  let host = screen.getByRole('button', { name }).parent;
  while (host !== null && host.type !== 'RCTScrollView') host = host.parent;
  return host !== null;
}

// How far from the edge of the screen the scroll around it starts: what scrolls is cut there.
function leftOfScroll(inside: ReturnType<typeof screen.getByRole>): number {
  let host = inside.parent;
  while (host !== null && host.type !== 'RCTScrollView') host = host.parent;
  let left = 0;
  for (; host !== null; host = host.parent) {
    const style = StyleSheet.flatten<ViewStyle>(host.props.style as ViewStyle);
    left += Number(style?.marginHorizontal ?? 0);
    if (host.type !== 'RCTScrollView') left += Number(style?.paddingLeft ?? 0);
  }
  return left;
}

const HELD = 'I held on';
const LAPSE = 'I had a lapse';
const BUSY = 'Keep busy';
const WRITE = 'Write';
const TALK = 'Dark thoughts? Talk to someone';

beforeEach(async () => {
  jest.useFakeTimers();
  storage = unwrap(await openStorage(createFakeStorage().deps));
  unwrap(
    await storage.profile.savePlan(null, {
      trigger: 'stress',
      action: { kind: 'custom', text: unwrap(parseCustomText('Call Camille')) },
    }),
  );
  unwrap(
    await storage.profile.saveReason(null, {
      kind: 'custom',
      text: unwrap(parseCustomText('My family')),
    }),
  );
});
afterEach(() => {
  Dimensions.set(initial);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it.each([
  [390, 844],
  [360, 780],
])('keeps the exits, a note and the help in place on a %s by %s screen', async (width, height) => {
  await open(width, height);
  for (const name of [HELD, LAPSE, BUSY, WRITE, TALK]) expect(scrolls(name)).toBe(false);
});

it.each([
  ['large text', 320, 711, 2],
  ['a low screen', 360, 480, 1],
])('keeps the exits in place with %s, and scrolls the rest', async (_, width, height, scale) => {
  await open(width, height, scale);
  for (const name of [HELD, LAPSE]) expect(scrolls(name)).toBe(false);
  for (const name of [BUSY, WRITE, TALK]) expect(scrolls(name)).toBe(true);
  // The help first, over the flower, and the two others under it.
  const drawn = JSON.stringify(screen.toJSON());
  const places = [TALK, 'Breathing guide', BUSY, WRITE].map((name) => drawn.indexOf(`"${name}"`));
  expect(Math.min(...places)).toBeGreaterThan(0);
  expect(places).toEqual([...places].sort((a, b) => a - b));
});

it.each([
  [HELD, 'held', '/held'],
  ['Close', 'closed', '/'],
])('records the visit left by "%s" as %s, once', async (name, outcome, path) => {
  const finish = jest.spyOn(storage.urges, 'finish');
  await open(360, 780);
  await fireEvent.press(screen.getByRole('button', { name }));
  await pass();
  expect(screen).toHavePathname(path);
  expect(finish.mock.calls.map(([, , ended]) => ended)).toEqual([outcome]);
});

it('hands the visit to the lapse screen, still open', async () => {
  const finish = jest.spyOn(storage.urges, 'finish');
  await open(360, 780);
  await fireEvent.press(screen.getByRole('button', { name: LAPSE }));
  await pass();
  expect(finish).not.toHaveBeenCalled();
  const [, key] = /^Visit (.+)$/.exec(String(screen.getByText(/^Visit/).props.children)) ?? [];
  await handedOffVisit(key)?.finish('lapse', Date.now());
  expect(finish.mock.calls.map(([, , ended]) => ended)).toEqual(['lapse']);
});

it('asks whether it has passed once the 20 minutes are over, and says it', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const question = 'Has it passed?';
  await open(360, 780);
  await pass(1_000);
  // The clock of the phone jumps, rather than 1,200 ticks one by one.
  const now = performance.now.bind(performance);
  let jump = 20 * MS_PER_MINUTE - 5_000;
  jest.spyOn(performance, 'now').mockImplementation(() => now() + jump);
  await pass(1_000);
  expect(screen.queryByText(question)).toBeNull();
  jump += 5_000;
  await pass(1_000);
  expect(screen.getByText(question)).toBeOnTheScreen();
  expect(announce.mock.calls.filter(([text]) => text === question)).toHaveLength(1);
});

it('says in the help button itself that it is for dark thoughts', async () => {
  await open(360, 780);
  const button = within(screen.getByRole('button', { name: TALK }));
  expect(button.getByText('Dark thoughts?')).toBeOnTheScreen();
  expect(button.getByText('Talk to someone')).toBeOnTheScreen();
});

it.each([
  [360, 780, 1],
  [320, 711, 2],
])('draws its title no larger than its longest word allows, %s by %s, text %s', async (...size) => {
  await open(...size);
  const [width, , fontScale] = size;
  const text = 'Breathe, this will pass';
  const title = screen.getByRole('header', { name: text });
  const { fontSize, lineHeight } = typography.heading;
  const room = width - 2 * spacing.screen;
  const scale = titleScale({ title: text, fontSize, room, fontScale, cap: maxFontScale.heading });
  expect(title.props.allowFontScaling).toBe(false);
  expect(title).toHaveStyle({
    fontSize: fontSize * scale,
    lineHeight: lineHeight * scale,
    textAlign: 'center',
  });
  // Nothing changes at the default size.
  if (fontScale === 1) expect(scale).toBe(1);
});

it('keeps the title, the plan and the reasons', async () => {
  await open(360, 780);
  expect(screen.getByRole('header', { name: 'Breathe, this will pass' })).toBeOnTheScreen();
  expect(screen.getByRole('timer', { name: '20 minutes left' })).toBeOnTheScreen();
  for (const text of [
    'If stress builds up, then Call Camille',
    'My family',
    'It often eases within a few minutes. Sometimes it takes longer.',
  ]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
});

describe('the rhythm of the breathing', () => {
  const rhythms = [
    'Breathe in 3 s, again 1 s, breathe out 6 s',
    'Breathe in 5 s, breathe out 5 s',
    'Breathe in 4 s, hold 4 s, breathe out 4 s, hold 4 s',
  ];
  const [LONG, EVEN, SQUARE] = rhythms;
  const spoken = () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    announce.mockClear();
    return () => announce.mock.calls.map(([text]) => text).filter((text) => rhythms.includes(text));
  };
  const phase = () => screen.getByLabelText('Breathing guide').props.accessibilityValue.text;
  const choose = async (from: string, detail: string) => {
    await fireEvent.press(screen.getByRole('button', { name: `Rhythm, ${from}` }));
    await pass();
    await fireEvent.press(screen.getByRole('radio', { name: new RegExp(detail) }));
    await pass(0);
  };

  it('is the long exhale before any choice, read once and shown only in the flower', async () => {
    const heard = spoken();
    await open(360, 780);
    await pass(1_000);
    expect(heard()).toEqual([LONG]);
    expect(screen.queryByText(rhythms[0] ?? '')).toBeNull();
    expect(screen.getByText('Long exhale')).toBeOnTheScreen();
  });

  it('is the one chosen last time, and the default one is not read before it', async () => {
    unwrap(await storage.settings.saveBreathingRhythm('even'));
    const heard = spoken();
    await open(360, 780);
    await pass(1_000);
    expect(heard()).toEqual([EVEN]);
    expect(screen.getByRole('button', { name: 'Rhythm, Even' })).toBeOnTheScreen();
  });

  it('starts a new breath once chosen, keeps the countdown, and is stored', async () => {
    const start = jest.spyOn(storage.urges, 'start');
    await open(360, 780);
    // In the middle of a second, and of the breath out.
    await pass(65_800);
    expect(phase()).toBe('Breathe out');
    const heard = spoken();
    await choose('Long exhale', '4 seconds each time');
    expect(phase()).toBe('Breathe in');
    expect(screen.getByText('4', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(heard()).toEqual([SQUARE]);
    expect(screen.getByRole('timer', { name: '19 minutes left' })).toBeOnTheScreen();
    await pass(3_900);
    expect(phase()).toBe('Breathe in');
    await pass(200);
    expect(phase()).toBe('Hold');
    expect(start).toHaveBeenCalledTimes(1);
    expect(unwrap(await storage.settings.loadBreathingRhythm())).toBe('square');
  });

  it('draws the petals once, with a stored rhythm and through each change', async () => {
    unwrap(await storage.settings.saveBreathingRhythm('square'));
    mockPetals.mounts = 0;
    await open(360, 780);
    await pass(1_000);
    expect(screen.getByRole('button', { name: 'Rhythm, Square' })).toBeOnTheScreen();
    expect(mockPetals.mounts).toBe(1);
    const petals = () => screen.container.queryAll(({ type }) => type === 'RNSVGUse');
    const drawn = petals();
    expect(drawn.length).toBeGreaterThan(0);
    const props = drawn.map((petal) => petal.props);
    await choose('Square', 'through the nose');
    await choose('Long exhale', 'out for 5 seconds');
    await pass(1_000);
    expect(mockPetals.mounts).toBe(1);
    petals().forEach((petal, index) => expect(petal.props).toBe(props[index]));
  });

  it('goes on with its breath when it is chosen again', async () => {
    await open(360, 780);
    await pass(5_000);
    await choose('Long exhale', 'through the nose');
    expect(phase()).toBe('Breathe out');
  });

  it('changes even when the choice cannot be stored', async () => {
    jest.spyOn(storage.settings, 'saveBreathingRhythm').mockResolvedValue(err('storage-failed'));
    await open(360, 780);
    await choose('Long exhale', 'out for 5 seconds');
    await pass(1_000);
    expect(screen.getByRole('button', { name: 'Rhythm, Even' })).toBeOnTheScreen();
  });
});

describe('the plans and the reasons', () => {
  const HIDE = 'Hide my plans and reasons';
  const SHOW = 'Show my plans and reasons';
  const TITLE = 'Your plans and reasons';
  const TEXTS = [
    'Your plan',
    'If stress builds up, then Call Camille',
    'Your reasons',
    'My family',
  ];
  const inTree = (text: string) => screen.queryByText(text, { includeHiddenElements: true });
  const button = (name: string) => screen.queryByRole('button', { name });
  const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
  // Gone from the tree, and not only from the eye.
  const expectHidden = () => {
    for (const text of TEXTS) expect(inTree(text)).toBeNull();
    expect(screen.getByRole('header', { name: TITLE })).toBeOnTheScreen();
    expect(button(SHOW)).toBeOnTheScreen();
    expect(button(HIDE)).toBeNull();
  };
  const expectShown = () => {
    for (const text of TEXTS) expect(screen.getByText(text)).toBeOnTheScreen();
    expect(inTree(TITLE)).toBeNull();
    expect(button(HIDE)).toBeOnTheScreen();
    expect(button(SHOW)).toBeNull();
  };
  // A choice that is read when the test says so.
  function holdChoice() {
    type Stored = Awaited<ReturnType<Storage['settings']['loadPlansHidden']>>;
    let answer: (stored: Stored) => void = () => undefined;
    jest
      .spyOn(storage.settings, 'loadPlansHidden')
      .mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    return (stored: Stored) => act(async () => answer(stored));
  }

  it('show before any choice, with the button right after their first label', async () => {
    await open(360, 780);
    expectShown();
    const drawn = JSON.stringify(screen.toJSON());
    const [label, ...rest] = TEXTS;
    const places = ['Breathing guide', label, HIDE, ...rest].map((name) =>
      drawn.indexOf(`"${name}"`),
    );
    expect(Math.min(...places)).toBeGreaterThan(0);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(unwrap(await storage.settings.loadPlansHidden())).toBe(false);
  });

  it('go and come back with the button, and nothing else changes', async () => {
    const others = () =>
      screen
        .getAllByRole('button')
        .map(({ props }) => props.accessibilityLabel as string | undefined)
        .filter((label) => label !== undefined && label !== HIDE && label !== SHOW);
    await open(360, 780);
    mockPetals.mounts = 0;
    const before = others();
    await press(HIDE);
    await pass();
    expectHidden();
    expect(others()).toEqual(before);
    for (const name of [HELD, LAPSE, BUSY, WRITE, TALK]) expect(button(name)).toBeOnTheScreen();
    expect(screen.getByLabelText('Breathing guide')).toBeOnTheScreen();
    expect(screen.getByRole('timer', { name: '20 minutes left' })).toBeOnTheScreen();
    await press(SHOW);
    await pass();
    expectShown();
    expect(mockPetals.mounts).toBe(0);
  });

  it.each(['ios', 'android'] as const)(
    'are said to be hidden, then shown, from the same button, on %s',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os);
      await open(360, 780);
      await pass(1_000);
      const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
      said.mockClear();
      const pressed = screen.getByRole('button', { name: HIDE });
      await press(HIDE);
      await pass();
      // Not a new button in its place, which would lose the focus of a screen reader.
      expect(screen.getByRole('button', { name: SHOW })).toBe(pressed);
      await press(SHOW);
      await pass();
      expect(screen.getByRole('button', { name: HIDE })).toBe(pressed);
      expect(said.mock.calls.map(([text]) => text)).toEqual([
        'Your plans and reasons are hidden.',
        'Your plans and reasons are shown.',
      ]);
    },
  );

  it.each([
    [true, expectHidden],
    [false, expectShown],
  ])('are as they were left at the next opening, hidden %s', async (hidden, expected) => {
    unwrap(await storage.settings.savePlansHidden(!hidden));
    await open(360, 780);
    await press(hidden ? HIDE : SHOW);
    await pass();
    await screen.unmount();
    await open(360, 780);
    expected();
  });

  it('never show before the choice is read, and neither does the button', async () => {
    const answer = holdChoice();
    await open(360, 780);
    await pass(5_000);
    for (const text of [...TEXTS, TITLE]) expect(inTree(text)).toBeNull();
    for (const name of [HIDE, SHOW]) expect(button(name)).toBeNull();
    await answer(ok(true));
    expectHidden();
  });

  it('are hidden when the choice cannot be read, until the button shows them', async () => {
    jest.spyOn(storage.settings, 'loadPlansHidden').mockResolvedValue(err('storage-failed'));
    await open(360, 780);
    expectHidden();
    await press(SHOW);
    await pass();
    expectShown();
  });

  it('follow the tap when the choice cannot be stored, through an exercise too', async () => {
    jest.spyOn(storage.settings, 'savePlansHidden').mockResolvedValue(err('storage-failed'));
    await open(360, 780);
    await press(HIDE);
    await pass();
    expectHidden();
    await press(BUSY);
    await pass();
    await press('Back to the breathing');
    await pass();
    expectHidden();
  });

  it('have no button when there are none', async () => {
    storage = unwrap(await openStorage(createFakeStorage().deps));
    await open(360, 780);
    for (const name of [HIDE, SHOW]) expect(button(name)).toBeNull();
  });
});

describe('the trusted person', () => {
  const MESSAGE = 'Message Lea';
  const LABEL = 'Your trusted person';
  const HIDE = 'Hide my plans, my reasons and my trusted person';
  const HINT = 'Opens help numbers';
  const PERSON_HINT = 'Opens help numbers and your trusted person';
  const NUMBER = '+33 6 39 98 01 23';
  let openURL: jest.SpyInstance;
  beforeEach(() => {
    openURL = jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(undefined);
  });

  const keep = async (name = 'Lea', number = NUMBER) =>
    unwrap(
      await storage.trustedPerson.save(
        unwrap(parseTrustedPerson({ name, number, message: 'Can we talk?' })),
      ),
    );
  // A new database, where nobody has written a plan or a reason.
  const withoutTexts = async () => {
    storage = unwrap(await openStorage(createFakeStorage().deps));
  };
  const button = (name: string) => screen.queryByRole('button', { name });
  async function press(name: string) {
    await fireEvent.press(screen.getByRole('button', { name }));
    await pass();
  }
  const drawn = () => JSON.stringify(screen.toJSON());
  const expectInOrder = (...texts: string[]) => {
    const tree = drawn();
    const places = texts.map((text) => tree.indexOf(`"${text}"`));
    expect(Math.min(...places)).toBeGreaterThan(0);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  };
  const expectNobody = () => {
    for (const trace of ['Lea', NUMBER, '33639980123']) expect(drawn()).not.toContain(trace);
  };

  it('can be written to between the plan and the reasons, in the messages of the phone', async () => {
    await keep();
    await open(360, 780);
    expectInOrder('Your plan', 'If stress builds up, then Call Camille', MESSAGE, 'Your reasons');
    expect(button(MESSAGE)).toHaveProp('accessibilityHint', 'Opens messages with your text');
    await press(MESSAGE);
    expect(openURL.mock.calls).toEqual([['sms:+33639980123&body=Can%20we%20talk%3F']]);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen).toHavePathname('/emergency');
  });

  it('goes with the plans and the reasons, and comes back with them', async () => {
    await keep();
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    await open(360, 780);
    await press(HIDE);
    expectNobody();
    expect(said).toHaveBeenLastCalledWith(
      'Your plans, your reasons and your trusted person are hidden.',
      { queue: true },
    );
    // What is left does not tell that there is someone.
    expect(drawn()).not.toMatch(/trusted person/);
    expect(button(TALK)).toHaveProp('accessibilityHint', HINT);
    await press(BUSY);
    expect(button('Talk to someone')).toHaveProp('accessibilityHint', HINT);
    await press('Back to the breathing');
    await press('Show my plans and reasons');
    expect(button(MESSAGE)).toBeOnTheScreen();
    expect(button(TALK)).toHaveProp('accessibilityHint', PERSON_HINT);
  });

  it('can be hidden and shown without a plan or a reason', async () => {
    await withoutTexts();
    await keep();
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    await open(360, 780);
    expectInOrder(LABEL, 'Hide my trusted person', MESSAGE);
    await press('Hide my trusted person');
    expectNobody();
    expect(screen.getByRole('header', { name: LABEL })).toBeOnTheScreen();
    expect(said).toHaveBeenLastCalledWith('Your trusted person is hidden.', { queue: true });
    await press('Show my trusted person');
    expect(button(MESSAGE)).toBeOnTheScreen();
    expect(said).toHaveBeenLastCalledWith('Your trusted person is shown.', { queue: true });
  });

  it('shows when the plans and the reasons cannot be read', async () => {
    await keep();
    jest.spyOn(storage.profile, 'load').mockResolvedValue(err('storage-failed'));
    await open(360, 780);
    expectInOrder(LABEL, 'Hide my trusted person', MESSAGE);
  });

  it('has the line of the button over the reasons when there is no plan', async () => {
    await withoutTexts();
    await keep();
    unwrap(await storage.profile.saveReason(null, { kind: 'preset', id: 'sleep' }));
    await open(360, 780);
    expectInOrder(LABEL, HIDE, MESSAGE, 'Your reasons', 'Sleep better');
  });

  it('never shows before the choice to hide is read', async () => {
    await keep();
    jest
      .spyOn(storage.settings, 'loadPlansHidden')
      .mockImplementation(() => new Promise(() => undefined));
    await open(360, 780);
    await pass(5_000);
    expectNobody();
  });

  it.each([
    ['on a common phone', 360, 780, 1],
    ['with large text', 320, 711, 2],
  ])('is in the hint of the help button, which stays as it is, %s', async (_, ...size) => {
    const help = () => screen.getByRole('button', { name: TALK });
    await open(...size);
    expect(help()).toHaveProp('accessibilityHint', HINT);
    const style = StyleSheet.flatten<ViewStyle>(help().props.style as ViewStyle);
    const scrolled = scrolls(TALK);
    await screen.unmount();
    await keep();
    await open(...size);
    expect(help()).toHaveProp('accessibilityHint', PERSON_HINT);
    expect(StyleSheet.flatten(help().props.style as ViewStyle)).toEqual(style);
    expect(scrolls(TALK)).toBe(scrolled);
    await press(BUSY);
    expect(button('Talk to someone')).toHaveProp('accessibilityHint', PERSON_HINT);
  });

  it.each([
    ['cannot be read', ok('unreadable' as const)],
    ['could not be loaded', err('storage-failed' as const)],
  ])('shows nothing of someone who %s', async (_, stored) => {
    await keep();
    jest.spyOn(storage.trustedPerson, 'load').mockResolvedValue(stored);
    await open(360, 780);
    expectNobody();
    expect(screen.queryByText(LABEL)).toBeNull();
    expect(button(TALK)).toHaveProp('accessibilityHint', HINT);
  });

  // The person, read only when the test says so, long after the screen has opened.
  async function openBefore() {
    await keep();
    const stored = await storage.trustedPerson.load();
    let answer = (_: typeof stored): void => undefined;
    jest
      .spyOn(storage.trustedPerson, 'load')
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await open(360, 780);
    await pass(1_000);
    return () => act(async () => answer(stored));
  }

  it('holds nothing back while it is read, and takes no tap as it comes', async () => {
    const come = await openBefore();
    for (const name of [HELD, LAPSE, TALK, 'Hide my plans and reasons'])
      expect(button(name)).toBeOnTheScreen();
    expect(screen.getByText('My family')).toBeOnTheScreen();
    await come();
    await touch(screen.getByRole('button', { name: MESSAGE }));
    expect(openURL).not.toHaveBeenCalled();
    await pass();
    await touch(screen.getByRole('button', { name: MESSAGE }));
    expect(openURL).toHaveBeenCalledTimes(1);
  });

  it.each([
    [TALK, '/help'],
    [HELD, '/held'],
  ])('never holds back "%s" as it comes', async (name, path) => {
    const come = await openBefore();
    await come();
    expect(button(MESSAGE)).toBeOnTheScreen();
    await touch(screen.getByRole('button', { name }));
    await pass();
    expect(screen).toHavePathname(path);
  });

  it('waits for the plans, so that it does not move down as they come', async () => {
    await keep();
    const stored = await storage.profile.load();
    let answer = (_: typeof stored): void => undefined;
    jest
      .spyOn(storage.profile, 'load')
      .mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await open(360, 780);
    expect(button(MESSAGE)).toBeNull();
    await act(async () => answer(stored));
    expectInOrder('Your plan', MESSAGE, 'Your reasons');
  });

  it('shows once added from the help over the screen', async () => {
    await open(360, 780);
    await press(TALK);
    expect(screen).toHavePathname('/help');
    await keep();
    await systemBack();
    await pass();
    expect(button(MESSAGE)).toBeOnTheScreen();
  });

  it('forgets the number of someone who has been replaced', async () => {
    openURL.mockRejectedValue(new Error('Nothing opened.'));
    await keep();
    await open(360, 780);
    await press(MESSAGE);
    expect(screen.getByRole('alert')).toHaveTextContent(new RegExp(NUMBER.slice(1)));
    await press(TALK);
    await keep('Zoe', '06 39 98 04 56');
    await systemBack();
    await pass();
    expect(button('Message Zoe')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expectNobody();
  });

  it('gives the number when nothing opens, reads it, and records nothing', async () => {
    openURL.mockRejectedValue(new Error(`Could not open URL sms:${NUMBER}`));
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    await keep();
    await open(360, 780);
    await press(MESSAGE);
    const line = `Messages didn't open. You can call them, or write to them from another app, at ${NUMBER}.`;
    expect(screen.getByRole('alert')).toHaveTextContent(line);
    expect(said).toHaveBeenLastCalledWith(line, { queue: true });
    expect(recordError).not.toHaveBeenCalled();
    await press(HIDE);
    expectNobody();
  });
});

describe('the exercises', () => {
  const EXERCISES = ['Join the wave', 'Ride the urge', 'Come back here'];
  const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
  const exercise = (name: string) => new RegExp(`^${name}, `);
  const list = () => screen.queryByRole('header', { name: 'Do something else for a while' });
  const guide = () => screen.queryByLabelText('Breathing guide');
  async function into(name: string) {
    await press(BUSY);
    await pass();
    await press(exercise(name));
    await pass();
  }
  // As Android does: the last one that listens answers first.
  function listenToBack() {
    const listening: Parameters<typeof BackHandler.addEventListener>[1][] = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, listener) => {
      listening.push(listener);
      return {
        remove: () => {
          listening.splice(listening.indexOf(listener), 1);
        },
      };
    });
    return () =>
      act(async () => void [...listening].reverse().some((listener) => listener({} as never)));
  }

  it.each([
    [390, 844, 1],
    [360, 780, 1],
    [320, 711, 2],
    [360, 480, 1],
  ])(
    'keep "I held on", the help and the countdown in place, %s by %s, text %s',
    async (...size) => {
      await open(...size);
      await press(BUSY);
      await pass();
      const inPlace = () => {
        for (const name of [HELD, 'Talk to someone']) expect(scrolls(name)).toBe(false);
        expect(screen.getByRole('timer')).toBeOnTheScreen();
        expect(screen.queryByRole('button', { name: LAPSE })).toBeNull();
      };
      inPlace();
      for (const name of EXERCISES) {
        await press(exercise(name));
        await pass();
        expect(list()).toBeNull();
        inPlace();
        await press('Back to the list');
        await pass();
        expect(list()).toBeOnTheScreen();
      }
    },
  );

  // The lines of the puzzle and the wave go from one edge to the other.
  it.each(EXERCISES)('leave "%s" the whole width of the screen', async (name) => {
    await open(360, 780);
    await into(name);
    expect(leftOfScroll(screen.getByRole('header'))).toBe(0);
  });

  it('go back to the list, then to a new breath, by the button of the phone too', async () => {
    const back = listenToBack();
    await open(360, 780);
    await into('Ride the urge');
    await back();
    expect(list()).toBeOnTheScreen();
    await back();
    expect(guide()).toBeOnTheScreen();
    expect(screen).toHavePathname('/emergency');
    await press(BUSY);
    await pass();
    await press('Back to the breathing');
    expect(guide()).toBeOnTheScreen();
  });

  it('leave the rhythm as it was chosen, stored or not', async () => {
    jest.spyOn(storage.settings, 'saveBreathingRhythm').mockResolvedValue(err('storage-failed'));
    await open(360, 780);
    await press('Rhythm, Long exhale');
    await pass();
    await fireEvent.press(screen.getByRole('radio', { name: /4 seconds each time/ }));
    await pass();
    await into('Join the wave');
    await press('Back to the list');
    await press('Back to the breathing');
    // From its first breath.
    expect(screen.getByRole('button', { name: 'Rhythm, Square' })).toBeOnTheScreen();
    expect(screen.getByText('4', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it.each(['ios', 'android'] as const)('let "Has it passed?" be said once, on %s', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    const said = () => announce.mock.calls.filter(([text]) => text === 'Has it passed?').length;
    const live = () =>
      screen.getByText('Has it passed?').props.accessibilityLiveRegion as string | undefined;
    await open(360, 780);
    await pass(20 * MS_PER_MINUTE);
    await pass(1_000);
    expect(live()).toBe('polite');
    expect(said()).toBe(os === 'ios' ? 1 : 0);
    await into('Join the wave');
    await press('Back to the list');
    await press('Back to the breathing');
    await pass();
    expect(live()).toBe('none');
    expect(said()).toBe(os === 'ios' ? 1 : 0);
  });

  it('are left for the title of the screen, read once, then the rhythm', async () => {
    await open(360, 780);
    await into('Join the wave');
    await press('Back to the list');
    await pass();
    const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    announced.mockClear();
    await press('Back to the breathing');
    await pass(1_000);
    expect(announced.mock.calls.map(([text]) => text)).toEqual([
      'Breathe, this will pass',
      'Breathe in 3 s, again 1 s, breathe out 6 s',
    ]);
  });

  it('are one visit with the breathing, whose countdown goes on', async () => {
    const start = jest.spyOn(storage.urges, 'start');
    const finish = jest.spyOn(storage.urges, 'finish');
    await open(360, 780);
    await into('Join the wave');
    await pass(3 * MS_PER_MINUTE);
    expect(screen.getByRole('timer', { name: '17 minutes left' })).toBeOnTheScreen();
    await press('Back to the list');
    await press('Back to the breathing');
    expect(screen.getByRole('timer', { name: '17 minutes left' })).toBeOnTheScreen();
    expect(start).toHaveBeenCalledTimes(1);
    expect(finish).not.toHaveBeenCalled();
  });

  it.each(EXERCISES)('end the visit as held from "%s", once', async (name) => {
    const finish = jest.spyOn(storage.urges, 'finish');
    await open(360, 780);
    await into(name);
    const held = screen.getByRole('button', { name: HELD });
    await fireEvent.press(held);
    await fireEvent.press(held);
    await pass();
    expect(screen).toHavePathname('/held');
    expect(finish.mock.calls.map(([, , ended]) => ended)).toEqual(['held']);
  });

  it('open the help over them, and are found as they were', async () => {
    await open(360, 780);
    await into('Come back here');
    await press('Skip');
    await pass();
    await press('Talk to someone');
    await pass();
    expect(screen).toHavePathname('/help');
    await systemBack();
    await pass();
    expect(screen.getByRole('header', { name: '4 things you can touch' })).toBeOnTheScreen();
  });

  it('store nothing, not even the two numbers', async () => {
    const stored = async () => unwrap(await storage.backup.read(0));
    await open(360, 780);
    const before = await stored();
    await into('Ride the urge');
    await press('Ride it');
    await pass(10_000);
    await press("That's enough");
    await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', {
      nativeEvent: { actionName: 'decrement' },
    });
    await press('See');
    expect(screen.getByRole('header', { name: 'From 7 to 6.' })).toBeOnTheScreen();
    await press('Back to the list');
    await pass();
    await press(exercise('Come back here'));
    await pass();
    await press('Ring 1 of 5');
    await press('Back to the list');
    await pass();
    await press(exercise('Join the wave'));
    await pass(5_000);
    expect(await stored()).toEqual(before);
    // Left, an exercise has forgotten everything.
    await press('Back to the list');
    await pass();
    await press(exercise('Ride the urge'));
    await pass();
    expect(screen.getByRole('adjustable').props.accessibilityValue).toMatchObject({ now: 7 });
  });
});

it.each([
  [TALK, '/help'],
  [WRITE, '/note'],
  [LAPSE, '/lapse'],
])('opens the right screen from "%s"', async (name, path) => {
  await open(360, 780);
  await fireEvent.press(screen.getByRole('button', { name }));
  await pass();
  expect(screen).toHavePathname(path);
});

describe('after "I held on"', () => {
  const HOME = 'Back to home';
  const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

  it('saves the visit without waiting for the screen that opens, and once for two taps', async () => {
    const finish = jest.spyOn(storage.urges, 'finish');
    await open(360, 780);
    const button = screen.getByRole('button', { name: HELD });
    await fireEvent.press(button);
    await fireEvent.press(button);
    // Nothing has been drawn or moved meanwhile.
    await act(async () => undefined);
    expect(finish.mock.calls.map(([, , ended]) => ended)).toEqual(['held']);
    await pass(10_000);
    expect(finish).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname('/held');
  });

  it('opens a calm screen that only says what was tapped, with its button ready', async () => {
    await open(360, 780);
    await press(HELD);
    await act(async () => undefined);
    expect(screen.getByRole('header', { name: 'You held on.' })).toBeOnTheScreen();
    expect(screen.getByText('Take your time.')).toBeOnTheScreen();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', { name: HOME })).toBeEnabled();
  });

  it('goes home from its button, once for two taps', async () => {
    const finish = jest.spyOn(storage.urges, 'finish');
    await open(360, 780);
    await press(HELD);
    await pass(1_000);
    const button = screen.getByRole('button', { name: HOME });
    await fireEvent.press(button);
    await fireEvent.press(button);
    await pass();
    expect(screen).toHavePathname('/');
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('keeps its button in place with large text on a small screen, and scrolls the rest', async () => {
    await open(320, 568, 2);
    await press(HELD);
    await pass(1_000);
    expect(scrolls(HOME)).toBe(false);
  });

  // What scrolls cuts what goes past it, and the wave goes from one edge of the screen to the other.
  it('leaves the wave the whole width of the screen', async () => {
    await open(360, 780);
    await press(HELD);
    await pass(1_000);
    expect(leftOfScroll(screen.getByRole('header', { name: 'You held on.' }))).toBe(0);
  });
});
