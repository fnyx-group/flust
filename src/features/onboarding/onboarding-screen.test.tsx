import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { EMPTY_DRAFT, type OnboardingStep } from '@/domain/onboarding';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { OnboardingScreen } from '@/features/onboarding/onboarding-screen';
import { SessionContext, type Session } from '@/features/session/session-context';
import { createErasedNotice } from '@/features/storage/erase-flow';
import { ErasedNoticeContext, StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The steps over the real database and navigation: what each one shows, and what it saves.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 1_000 } }));
jest.mock('@/features/reminders/notifier', () => ({ notifier: {} }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const NOW = Date.UTC(2026, 11, 18, 21, 14);
const english = createI18n('en');
const lock = { locked: false, security: { kind: 'none' } } as LockApi;
const notice = createErasedNotice();
let storage: Storage;
let session: Session;

const pass = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(500);
  });

async function press(name: string | RegExp, role = 'button') {
  await fireEvent.press(screen.getByRole(role, { name }));
  await pass();
}

const saved = async () => unwrap(await storage.onboarding.loadDraft()).answers;

function Root() {
  return (
    <I18nextProvider i18n={english}>
      <LockContext value={lock}>
        <StorageContext value={storage}>
          <ErasedNoticeContext value={notice}>
            <SessionContext value={session}>
              <Stack screenOptions={{ headerShown: false }} />
            </SessionContext>
          </ErasedNoticeContext>
        </StorageContext>
      </LockContext>
    </I18nextProvider>
  );
}

async function openAt(step: OnboardingStep, answers = EMPTY_DRAFT.answers) {
  session = {
    journey: null,
    draft: { step, answers },
    unlockedRanks: [],
    announcedSeal: 0,
    latestLapse: null,
    checkIns: [],
    lowMoodDismissedDay: null,
    setJourney: jest.fn(),
    setLapses: jest.fn(),
    announceUnlock: () => false,
    announceSeal: () => false,
    setCheckIn: jest.fn(),
    dismissLowMood: jest.fn(),
  };
  await renderRouter({ _layout: Root, index: OnboardingScreen }, { initialUrl: '/' });
  await pass();
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  storage = unwrap(await openStorage(createFakeStorage().deps));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const groundOf = (text: string) => {
  let node = screen.getByText(text).parent;
  while (node !== null) {
    const { style } = node.props as { style?: ViewStyle };
    const flat = StyleSheet.flatten(style);
    if (flat?.flex === 1 && flat.backgroundColor !== undefined) return flat.backgroundColor;
    node = node.parent;
  }
  return null;
};

it.each([
  ['moves the loop of the welcome screen', false, 1],
  ['keeps it still with Reduce Motion on', true, 0],
] as const)('%s', async (_, reduceMotion, movements) => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduceMotion);
  const timing = jest.spyOn(Animated, 'timing');
  await openAt('welcome');
  expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen();
  const swells = timing.mock.calls.filter(([, { duration }]) => duration === 35_000);
  expect(swells).toHaveLength(movements);

  const [room] = screen.container.queryAll((node) => {
    const style = StyleSheet.flatten<ViewStyle>(node.props.style as ViewStyle);
    return style?.maxHeight === 353;
  });
  if (room === undefined) throw new Error('No room for the loop.');
  await fireEvent(room, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 400 } },
  });
  // The drawing follows that movement.
  expect(JSON.stringify(room.toJSON())).toContain('"rotate":"0deg"');
});

it('chooses several reasons at once, and keeps them', async () => {
  await openAt('reasons');
  expect(screen.getAllByRole('checkbox', { checked: false })).toHaveLength(7);
  await press('Sleep better', 'checkbox');
  await press('Get my energy back', 'checkbox');
  expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2);
  await press('Sleep better', 'checkbox');
  expect((await saved()).reasons).toEqual([{ kind: 'preset', id: 'energy' }]);
});

it('leaves the room of the icons to large text', async () => {
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  // The mark of a choice is empty: the icons are the only drawings of the cards.
  const drawings = () =>
    screen
      .getAllByRole('checkbox')
      .filter((card) => JSON.stringify(card.toJSON()).includes('bbWidth')).length;
  const textScale = (fontScale: number) =>
    act(async () => {
      const window = { width: 320, height: 711, scale: 2, fontScale };
      Dimensions.set({ window, screen: window });
    });
  await textScale(1);
  await openAt('reasons');
  expect(drawings()).toBe(7);
  await textScale(2);
  expect(drawings()).toBe(0);
  await act(async () => Dimensions.set(initial));
});

describe('an answer in the own words of the person', () => {
  const type = async (label: string, text: string) => {
    const field = screen.getByLabelText(label);
    await fireEvent(field, 'focus', { nativeEvent: {} });
    await fireEvent.changeText(field, text);
    await fireEvent(field, 'blur', { nativeEvent: {} });
    await pass();
  };

  it('is saved as a reason, beside the ones chosen', async () => {
    await openAt('reasons', {
      ...EMPTY_DRAFT.answers,
      reasons: [{ kind: 'preset', id: 'energy' }],
    });
    await type('Write my own', 'Read at night');
    expect((await saved()).reasons).toEqual([
      { kind: 'preset', id: 'energy' },
      { kind: 'custom', text: 'Read at night' },
    ]);
  });

  it('is saved as the action of the plan', async () => {
    await openAt('plan');
    await type('Something else', 'I read a chapter');
    expect((await saved()).plan?.action).toEqual({ kind: 'custom', text: 'I read a chapter' });
  });

  // The field at 700 in the content, 55 points high, with 300 points for the scroll.
  it.each([
    ['reasons', 'Write my own'],
    ['plan', 'Something else'],
  ] as const)('stays above the keyboard in the step of the %s', async (step, label) => {
    const scrollTo = jest.fn();
    const native = jest.requireMock<{ default: { prototype: object } }>(
      'react-native/Libraries/Components/ScrollView/ScrollView',
    );
    Object.assign(native.default.prototype, { scrollTo, getInnerViewRef: () => 'content' });
    Object.assign(View.prototype, {
      measureLayout: (_content: unknown, done: (...place: number[]) => void) =>
        done(0, 700, 280, 55),
    });
    await openAt(step);
    const field = screen.getByLabelText(label);
    let scroll = field.parent;
    while (scroll !== null && scroll.type !== 'RCTScrollView') scroll = scroll.parent;
    if (scroll === null) throw new Error('The field is not in a scroll.');
    await fireEvent(scroll, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 280, height: 300 } },
    });
    await fireEvent(field, 'focus', { nativeEvent: {} });
    await pass();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 755 - 300, animated: expect.any(Boolean) });
  });
});

it('says the step in words, and shows it in figures', async () => {
  await openAt('risk-moments');
  expect(screen.getByRole('progressbar', { name: 'Step 2 of 4' })).toBeOnTheScreen();
  expect(screen.getByText('2 / 4', { includeHiddenElements: true })).toBeOnTheScreen();
});

it('is on the pale ground for the hard moments, and not for the plan', async () => {
  await openAt('risk-moments');
  const pale = groundOf('Stress');
  expect(pale).not.toBeNull();
  await press('Continue');
  const ground = groundOf('What will you do when an urge comes?');
  expect(ground).not.toBeNull();
  expect(ground).not.toBe(pale);
});

it('changes both parts of the plan', async () => {
  await openAt('plan', { ...EMPTY_DRAFT.answers, riskMoments: ['stress'] });
  expect(screen.getByRole('header', { name: 'If' })).toBeOnTheScreen();
  const then = screen.getByRole('header', { name: 'Then' });
  // Its italic draws past its edges, where Android cuts by default.
  expect(then).toHaveStyle({ overflow: 'visible' });
  expect(StyleSheet.flatten(then.props.style as ViewStyle)?.paddingLeft).toBeGreaterThan(0);
  const field = screen.getByRole('button', { name: /^If / });
  expect(field).toHaveProp('accessibilityHint', 'Opens the list of moments');
  await press(/^If /);
  await press('stress builds up', 'radio');
  await press('I go out for a ten-minute walk', 'radio');
  expect((await saved()).plan).toEqual({
    trigger: 'stress',
    action: { kind: 'preset', id: 'walk-ten-minutes' },
  });
});

describe('the start point', () => {
  const YESTERDAY = NOW - MS_PER_DAY;

  it('has the date and the time only for a start in the past', async () => {
    await openAt('start');
    expect(screen.queryByRole('button', { name: /^Start of the streak/ })).toBeNull();
    await press('Pick a date', 'radio');
    expect(screen.getByRole('button', { name: /^Start of the streak, / })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Time, / })).toBeOnTheScreen();
    expect((await saved()).start).toEqual({ kind: 'past', at: YESTERDAY });
  });

  it('opens one of them at a time, and says which', async () => {
    await openAt('start', { ...EMPTY_DRAFT.answers, start: { kind: 'past', at: YESTERDAY } });
    const date = () => screen.getByRole('button', { name: /^Start of the streak, / });
    const time = () => screen.getByRole('button', { name: /^Time, / });
    expect(date()).toBeCollapsed();
    await press(/^Start of the streak, /);
    expect(date()).toBeExpanded();
    expect(screen.getByText('December 2026')).toBeOnTheScreen();
    await press(/^Time, /);
    expect(date()).toBeCollapsed();
    expect(time()).toBeExpanded();
    expect(screen.queryByText('December 2026')).toBeNull();
  });

  it('changes the time by steps, and never goes past now', async () => {
    // Screen readers have one adjustable element, and its buttons are for touch.
    const step = (name: string) => screen.getByLabelText(name, { includeHiddenElements: true });
    const tap = async (name: string) => {
      await fireEvent.press(step(name));
      await pass();
    };
    await openAt('start', { ...EMPTY_DRAFT.answers, start: { kind: 'past', at: YESTERDAY } });
    await press(/^Time, /);
    await tap('One hour earlier');
    expect((await saved()).start).toEqual({ kind: 'past', at: YESTERDAY - MS_PER_HOUR });
    await tap('Five minutes later');
    expect((await saved()).start).toEqual({
      kind: 'past',
      at: YESTERDAY - MS_PER_HOUR + MS_PER_MINUTE,
    });
    await press(/^Start of the streak, /);
    expect(screen.getByRole('button', { name: /December 19/ })).toBeDisabled();
    // Today at the time of the row, then one hour later, which would be in the future.
    await press(/December 18/);
    await press(/^Time, /);
    await tap('One hour later');
    expect((await saved()).start).toEqual({ kind: 'past', at: NOW });
    expect(step('One hour later')).toBeDisabled();
    expect(step('Five minutes later')).toBeDisabled();
  });

  it('keeps the date picked, through "Now" and back', async () => {
    await openAt('start', { ...EMPTY_DRAFT.answers, start: { kind: 'past', at: YESTERDAY } });
    await press(/^Start of the streak, /);
    await press(/December 15/);
    await press('Now', 'radio');
    expect((await saved()).start).toEqual({ kind: 'now' });
    await press('Pick a date', 'radio');
    expect((await saved()).start).toEqual({ kind: 'past', at: NOW - 3 * MS_PER_DAY });
  });

  it('can be the new day once midnight has passed on the step', async () => {
    await openAt('start', { ...EMPTY_DRAFT.answers, start: { kind: 'past', at: YESTERDAY } });
    await press(/^Start of the streak, /);
    expect(screen.getByRole('button', { name: /December 19/ })).toBeDisabled();
    await press(/^Start of the streak, /);
    jest.setSystemTime(NOW + 3 * MS_PER_HOUR);
    await press(/^Start of the streak, /);
    expect(screen.getByRole('button', { name: /December 19/ })).toBeEnabled();
  });

  it('has its choices named for screen readers only', async () => {
    await openAt('start');
    expect(screen.getByLabelText('Starting point')).toHaveProp('accessibilityRole', 'radiogroup');
    expect(screen.queryByText('Starting point')).toBeNull();
  });

  it('says the date in full, and follows the one that is picked', async () => {
    await openAt('start', { ...EMPTY_DRAFT.answers, start: { kind: 'past', at: YESTERDAY } });
    await press(/^Start of the streak, /);
    await press(/December 15/);
    expect((await saved()).start).toEqual({ kind: 'past', at: NOW - 3 * MS_PER_DAY });
    expect(
      screen.getByRole('button', { name: /^Start of the streak, .*December 15/ }),
    ).toBeExpanded();
  });
});
