import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Animated, StyleSheet, type ViewStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { EMPTY_DRAFT, type OnboardingStep } from '@/domain/onboarding';
import { err } from '@/domain/result';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import type { AuthOutcome } from '@/features/lock/auth-outcome';
import { authenticate } from '@/features/lock/local-auth';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { UNANSWERED_MS } from '@/features/lock/unanswered';
import { OnboardingScreen } from '@/features/onboarding/onboarding-screen';
import { SessionContext, type Session } from '@/features/session/session-context';
import { createErasedNotice } from '@/features/storage/erase-flow';
import { ErasedNoticeContext, StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { pressAtOnce } from '@test/at-once';
import { fakePlaces, writeIn } from '@test/fakes/fake-places';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The steps over the real database and navigation: what each one shows, and what it saves.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 1_000 } }));
const mockAskPermission = jest.fn();
jest.mock('@/features/reminders/notifier', () => ({
  notifier: {
    getPermission: async () => ({ granted: false, canAskAgain: true, neverAsked: true }),
    requestPermission: () => mockAskPermission(),
  },
}));
jest.mock('@/features/lock/local-auth', () => ({ authenticate: jest.fn() }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const NOW = Date.UTC(2026, 11, 18, 21, 14);
const english = createI18n('en');
let security: LockApi['security'];
const notice = createErasedNotice();
const applySettings = jest.fn();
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
      <LockContext
        value={
          {
            locked: false,
            security,
            refreshSecurity: async () => security,
            applySettings,
            withSystemScreen: (task: () => Promise<unknown>) => task(),
          } as Partial<LockApi> as LockApi
        }
      >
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
  security = { kind: 'none' };
  storage = unwrap(await openStorage(createFakeStorage().deps));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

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

describe('answers that come faster than the screen is drawn', () => {
  const answer = (name: string) => screen.getByRole('checkbox', { name });
  const next = () => screen.getByRole('button', { name: 'Continue' });

  it('are all kept among the reasons', async () => {
    await openAt('reasons');
    await pressAtOnce(answer('Sleep better'), answer('Get my energy back'));
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2);
    expect((await saved()).reasons).toHaveLength(2);
  });

  it('are all kept among the moments', async () => {
    await openAt('risk-moments');
    await pressAtOnce(answer('Stress'), answer('Boredom'));
    expect((await saved()).riskMoments).toEqual(['stress', 'boredom']);
  });

  it('are kept when "Continue" comes as fast', async () => {
    await openAt('risk-moments');
    await pressAtOnce(answer('Stress'), next());
    await pass();
    expect(screen.queryByRole('checkbox', { name: 'Stress' })).toBeNull();
    expect((await saved()).riskMoments).toEqual(['stress']);
  });

  it('are all kept when the lock and the reminder are turned off', async () => {
    await openAt('start', {
      ...EMPTY_DRAFT.answers,
      protection: { lock: true, checkInReminder: true },
    });
    await pressAtOnce(...screen.getAllByRole('switch'));
    await pass();
    expect((await saved()).protection).toEqual({ lock: false, checkInReminder: false });
  });
});

it('finishes with the lock as it was left, though it is not drawn yet', async () => {
  applySettings.mockClear();
  await openAt('start', {
    ...EMPTY_DRAFT.answers,
    protection: { lock: true, checkInReminder: false },
  });
  await pressAtOnce(
    screen.getByRole('switch', { name: /^Lock/ }),
    screen.getByRole('button', { name: 'Start' }),
  );
  await pass();
  expect(unwrap(await storage.lock.loadSettings()).enabled).toBe(false);
  expect(applySettings.mock.calls).toEqual([[expect.objectContaining({ enabled: false })]]);
});

describe('the protection and the end of the onboarding', () => {
  const lockSwitch = () => screen.getByRole('switch', { name: /^Lock/ });
  const reminderSwitch = () => screen.getByRole('switch', { name: 'Evening check-in' });
  const start = () => screen.getByRole('button', { name: 'Start' });
  const lockStored = async () => unwrap(await storage.lock.loadSettings()).enabled;
  const withLock = {
    ...EMPTY_DRAFT.answers,
    protection: { lock: true, checkInReminder: false },
  };
  let answer: (outcome: AuthOutcome) => void;

  beforeEach(() => {
    applySettings.mockClear();
    security = { kind: 'passcode' };
    jest
      .mocked(authenticate)
      .mockReset()
      .mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    mockAskPermission.mockReset().mockReturnValue(new Promise(() => undefined));
  });

  it('waits for the answer of the phone before it ends', async () => {
    await openAt('start');
    await pressAtOnce(lockSwitch(), start());
    await pass();
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(session.setJourney).not.toHaveBeenCalled();
    expect(start()).toBeDisabled();

    await act(async () => answer('success'));
    expect(lockSwitch()).toBeChecked();
    expect(start()).toBeEnabled();
    await press('Start');
    expect(session.setJourney).toHaveBeenCalledTimes(1);
    expect(await lockStored()).toBe(true);
    expect(applySettings.mock.calls).toEqual([[expect.objectContaining({ enabled: true })]]);
  });

  it('can end once the prompt is cancelled', async () => {
    await openAt('start');
    await press(/^Lock/, 'switch');
    expect(start()).toBeDisabled();
    await act(async () => answer('cancelled'));
    expect(screen.getByRole('alert')).toHaveTextContent('The lock stays off.');
    expect(lockSwitch()).toBeEnabled();
    expect(start()).toBeEnabled();
    await press('Start');
    expect(session.setJourney).toHaveBeenCalledTimes(1);
    expect(await lockStored()).toBe(false);
  });

  it.each([
    ['the lock', lockSwitch],
    ['the reminder', reminderSwitch],
  ])('can end once the question for %s failed, and says so', async (_, toggle) => {
    jest.mocked(authenticate).mockRejectedValue(new Error('No activity'));
    mockAskPermission.mockRejectedValue(new Error('No activity'));
    await openAt('start');
    await fireEvent.press(toggle());
    await pass();
    expect(toggle()).not.toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
    expect(start()).toBeEnabled();
  });

  it('stays on the step while the phone is asked', async () => {
    await openAt('start');
    await press(/^Lock/, 'switch');
    const back = () => screen.getByRole('button', { name: 'Back' });
    expect(back()).toBeDisabled();
    await act(async () => answer('success'));
    expect(back()).toBeEnabled();
  });

  it('can end when the system never answers', async () => {
    await openAt('start');
    await press('Evening check-in', 'switch');
    expect(start()).toBeDisabled();
    await act(async () => jest.advanceTimersByTimeAsync(UNANSWERED_MS));
    expect(start()).toBeEnabled();
  });

  it('goes on with its end when an answer given up comes late', async () => {
    let allow = (): void => undefined;
    mockAskPermission.mockReturnValue(
      new Promise((resolve) => {
        allow = () => resolve({ granted: true, canAskAgain: true, neverAsked: false });
      }),
    );
    jest.spyOn(storage.onboarding, 'complete').mockReturnValueOnce(new Promise(() => undefined));
    await openAt('start');
    await press('Evening check-in', 'switch');
    await act(async () => jest.advanceTimersByTimeAsync(UNANSWERED_MS));
    await press('Start');
    expect(start()).toBeDisabled();
    await act(async () => allow());
    await pass();
    expect(start()).toBeDisabled();
    expect(reminderSwitch()).not.toBeChecked();
  });

  it('opens one prompt for two switches turned on at once', async () => {
    await openAt('start');
    await pressAtOnce(lockSwitch(), reminderSwitch());
    await pass();
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(mockAskPermission).not.toHaveBeenCalled();
  });

  it('keeps the lock that is being stored, and gives it back when that fails', async () => {
    const complete = jest.spyOn(storage.onboarding, 'complete');
    let fail = (): void => undefined;
    complete.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (fail = resolve));
      return err('storage-failed');
    });
    await openAt('start', withLock);
    await pressAtOnce(start(), lockSwitch());
    expect(lockSwitch()).toBeChecked();
    expect(lockSwitch()).toBeDisabled();
    expect(reminderSwitch()).toBeDisabled();

    await act(async () => fail());
    expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
    await press(/^Lock/, 'switch');
    expect(lockSwitch()).not.toBeChecked();
    await press('Start');
    expect(await lockStored()).toBe(false);
  });

  it('stores the lock as the switch shows it', async () => {
    await openAt('start', withLock);
    await pressAtOnce(start(), lockSwitch());
    await pass();
    expect(lockSwitch()).toBeChecked();
    expect(await lockStored()).toBe(true);
  });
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
    await type('Write another reason', 'Read at night');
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

  it.each([
    ['reasons', 'Write another reason'],
    ['plan', 'Something else'],
  ] as const)('stays above the keyboard in the step of the %s', async (step, label) => {
    const { scrollTo, shown } = fakePlaces({ y: 700, height: 55 });
    await openAt(step);
    await writeIn(screen.getByLabelText(label), 0);
    await pass();
    expect(scrollTo).toHaveBeenLastCalledWith(shown);
  });
});

it('reads the title of each step that comes, on the way back too', async () => {
  await openAt('reasons');
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockClear();
  await press('Continue');
  await press('Continue');
  await press('Back');
  expect(announce.mock.calls.map(([text]) => text)).toEqual([
    'When is it hardest?',
    'Your first plan',
    'When is it hardest?',
  ]);
});

it('says the step in words, and shows it in figures', async () => {
  await openAt('risk-moments');
  expect(screen.getByRole('progressbar', { name: 'Step 2 of 4' })).toBeOnTheScreen();
  expect(screen.getByText('2 / 4', { includeHiddenElements: true })).toBeOnTheScreen();
});

it('changes both parts of the plan', async () => {
  await openAt('plan', { ...EMPTY_DRAFT.answers, riskMoments: ['stress'] });
  expect(screen.getByRole('header', { name: 'If' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Then' })).toBeOnTheScreen();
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

describe('what is under the switch of the lock', () => {
  const FALLBACK = "With your phone's passcode as a fallback";
  const MISSING = 'Add a screen lock to the phone to turn this on.';
  const shown = () => [FALLBACK, MISSING].filter((text) => screen.queryByText(text) !== null);

  it.each<[string, LockApi['security'], string[]]>([
    ['a fingerprint', { kind: 'biometric', biometric: 'fingerprint' }, [FALLBACK]],
    ['a code alone', { kind: 'passcode' }, []],
    ['nothing flust could read', { kind: 'unknown' }, []],
    ['no lock', { kind: 'none' }, [MISSING]],
  ])('follows a phone with %s', async (_, phone, texts) => {
    security = phone;
    await openAt('start');
    expect(shown()).toEqual(texts);
  });

  it('is said once more on a tap when the phone has no lock, and nothing turns on', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
    await openAt('start');
    await press('Lock flust', 'switch');
    expect(announce).toHaveBeenCalledWith(MISSING);
    expect(shown()).toEqual([MISSING]);
    expect(screen.getByRole('switch', { name: 'Lock flust' })).not.toBeChecked();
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

  it('counts each step when they come faster than the screen is drawn', async () => {
    await openAt('start', { ...EMPTY_DRAFT.answers, start: { kind: 'past', at: YESTERDAY } });
    await press(/^Time, /);
    const earlier = screen.getByLabelText('One hour earlier', { includeHiddenElements: true });
    await pressAtOnce(earlier, earlier, earlier);
    expect((await saved()).start).toEqual({ kind: 'past', at: YESTERDAY - 3 * MS_PER_HOUR });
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
