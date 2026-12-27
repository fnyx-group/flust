import { Stack, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Dimensions, Platform } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { parseCustomText } from '@/domain/custom-text';
import type { Reason } from '@/domain/onboarding';
import { err } from '@/domain/result';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { PlanScreen } from '@/features/profile/plan-screen';
import { ReasonScreen } from '@/features/profile/reason-screen';
import { ReasonsAndPlansScreen } from '@/features/profile/reasons-and-plans-screen';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { LINE_SHARE } from '@/ui/keyboard-screen';
import { typography } from '@/ui/theme';
import { unwrap } from '@test/arbitraries';
import { fakePlaces, scrollOf, writeIn } from '@test/fakes/fake-places';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The reasons and plans over the real database and navigation.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 1_000 } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const english = createI18n('en');
const lock = { locked: false } as LockApi;
const own = (text: string): Reason => ({ kind: 'custom', text: unwrap(parseCustomText(text)) });
const PLAN = 'If stress builds up, then I go out for a ten-minute walk.';
let storage: Storage;

const pass = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(500);
  });

async function press(name: string | RegExp, role: 'button' | 'radio' | 'checkbox' = 'button') {
  await fireEvent.press(screen.getByRole(role, { name }));
  await pass();
}

const stored = async () => unwrap(await storage.profile.loadEntries());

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

async function open() {
  await renderRouter(
    {
      _layout: Root,
      index: ReasonsAndPlansScreen,
      'reasons-and-plans': ReasonsAndPlansScreen,
      reason: function ReasonRoute() {
        return <ReasonScreen idParam={useLocalSearchParams().id} />;
      },
      plan: function PlanRoute() {
        return <PlanScreen idParam={useLocalSearchParams().id} />;
      },
    },
    { initialUrl: '/' },
  );
  await pass();
}

beforeEach(async () => {
  jest.useFakeTimers();
  storage = unwrap(await openStorage(createFakeStorage().deps));
  unwrap(await storage.profile.saveReason(null, { kind: 'preset', id: 'sleep' }));
  unwrap(await storage.profile.saveReason(null, own('Read at night')));
  unwrap(
    await storage.profile.savePlan(null, {
      trigger: 'stress',
      action: { kind: 'preset', id: 'walk-ten-minutes' },
    }),
  );
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('shows each reason and each plan, whose card reads as its whole sentence', async () => {
  await open();
  expect(screen.getByRole('button', { name: 'Sleep better' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Read at night' })).toBeOnTheScreen();
  expect(screen.getByText('If stress builds up')).toBeOnTheScreen();
  await press(PLAN);
  expect(screen).toHavePathname('/plan');
  expect(screen.getByText('Keep at least one plan.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Delete this plan' })).toBeNull();
});

it('saves a moment as it is toggled, and puts it back when the save fails', async () => {
  await open();
  await press('Boredom', 'checkbox');
  expect((await stored()).riskMoments).toEqual(['boredom']);
  jest.spyOn(storage.profile, 'saveRiskMoments').mockResolvedValueOnce(err('storage-failed'));
  await press('Stress', 'checkbox');
  expect(screen.getByRole('alert')).toHaveTextContent('The change could not be saved.');
  expect(screen.getByRole('checkbox', { name: 'Stress' })).not.toBeChecked();
});

async function fill() {
  for (let index = 3; index <= 10; index += 1) {
    unwrap(await storage.profile.saveReason(null, own(`Reason ${index}`)));
  }
  for (let index = 2; index <= 5; index += 1) {
    const action = { kind: 'custom' as const, text: unwrap(parseCustomText(`Action ${index}`)) };
    unwrap(await storage.profile.savePlan(null, { trigger: 'stress', action }));
  }
}

it('says that a list is full instead of opening the editor', async () => {
  await fill();
  await open();
  await press('Add a reason');
  expect(screen.getByRole('alert')).toHaveTextContent(/^10 reasons at most/);
  await press('Add a plan');
  expect(screen.getByRole('alert')).toHaveTextContent(/^5 plans at most/);
  expect(screen).toHavePathname('/');
});

it.each([
  ['Add a reason', 'Read at night', 'Remove this reason', 'Remove'],
  ['Add a plan', PLAN, 'Delete this plan', 'Delete'],
])('no longer says it once one is gone: %s', async (add, row, remove, confirm) => {
  await fill();
  await open();
  await press(add);
  expect(screen.getByRole('alert')).toBeOnTheScreen();
  await press(row);
  await press(remove);
  await press(confirm);
  expect(screen).toHavePathname('/');
  expect(screen.queryByRole('alert')).toBeNull();
});

describe('a second tap while the editor opens', () => {
  it.each([
    ['a reason', 'Read at night', '/reason'],
    ['a plan', PLAN, '/plan'],
    ['a new reason', 'Add a reason', '/reason'],
    ['a new plan', 'Add a plan', '/plan'],
  ])('opens no second editor of %s', async (_, name, path) => {
    await open();
    const row = screen.getByRole('button', { name });
    await fireEvent.press(row);
    await fireEvent.press(row);
    await pass();
    expect(screen).toHavePathname(path);
    await press('Back');
    expect(screen).toHavePathname('/');
  });
});

describe('with two plans', () => {
  const OTHER = 'If stress builds up, then Call Camille';
  beforeEach(async () => {
    const action = { kind: 'custom' as const, text: unwrap(parseCustomText('Call Camille')) };
    unwrap(await storage.profile.savePlan(null, { trigger: 'stress', action }));
  });

  it('opens each plan and each reason on its own editor', async () => {
    await open();
    await press(PLAN);
    expect(screen.getByRole('radio', { name: 'I go out for a ten-minute walk' })).toBeChecked();
    await press('Back');
    await press(OTHER);
    expect(screen.getByDisplayValue('Call Camille')).toBeOnTheScreen();
    await press('Back');
    await press('Sleep better');
    expect(screen.getByRole('radio', { name: 'Sleep better' })).toBeChecked();
    await press('Back');
    await press('Read at night');
    expect(screen.getByDisplayValue('Read at night')).toBeOnTheScreen();
  });

  it('removes the plan that is open, once it is confirmed', async () => {
    await open();
    await press(PLAN);
    await press('Delete this plan');
    await press('Cancel');
    expect((await stored()).plans).toHaveLength(2);
    await press('Delete this plan');
    await press('Delete');
    expect(screen).toHavePathname('/');
    expect(screen.getByRole('button', { name: OTHER })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: PLAN })).toBeNull();
  });
});

it('removes the reason that is open, once it is confirmed', async () => {
  await open();
  await press('Read at night');
  await press('Remove this reason');
  await press('Cancel');
  expect((await stored()).reasons).toHaveLength(2);
  await press('Remove this reason');
  await press('Remove');
  expect((await stored()).reasons.map(({ reason }) => reason)).toEqual([
    { kind: 'preset', id: 'sleep' },
  ]);
  expect(screen).toHavePathname('/');
});

it('asks before leaving a plan with unsaved changes', async () => {
  await open();
  await press(PLAN);
  await press('I start the guided breathing', 'radio');
  await press('Back');
  expect(screen).toHavePathname('/plan');
  await press('Keep editing');
  await press('Save');
  expect((await stored()).plans[0]?.plan.action).toEqual({
    kind: 'preset',
    id: 'guided-breathing',
  });
  expect(screen).toHavePathname('/');
});

it('leaves without saving when the person says so', async () => {
  await open();
  await press(PLAN);
  await press('I start the guided breathing', 'radio');
  await press('Back');
  await press("Don't save");
  expect(screen).toHavePathname('/');
  expect(screen.getByRole('button', { name: PLAN })).toBeOnTheScreen();
});

it('keeps the editor and the text when a save fails, and saves at the next try', async () => {
  await open();
  await press('Read at night');
  await fireEvent.changeText(screen.getByLabelText('Write my own'), 'Read in bed');
  jest.spyOn(storage.profile, 'saveReason').mockResolvedValueOnce(err('storage-failed'));
  await press('Save');
  expect(screen.getByRole('alert')).toHaveTextContent('Saving failed. Try again.');
  expect(screen).toHavePathname('/reason');
  expect(screen.getByDisplayValue('Read in bed')).toBeOnTheScreen();
  await press('Save');
  expect(screen).toHavePathname('/');
  expect(screen.getByRole('button', { name: 'Read in bed' })).toBeOnTheScreen();
});

// Both taps come before the button is drawn again.
it('saves once for two taps', async () => {
  const save = jest.spyOn(storage.profile, 'saveReason');
  await open();
  await press('Add a reason');
  await press('Be there for my loved ones', 'radio');
  const { onClick } = screen.getByRole('button', { name: 'Save' }).props as {
    onClick: (event: object) => void;
  };
  await act(async () => {
    onClick({ nativeEvent: {} });
    onClick({ nativeEvent: {} });
  });
  await pass();
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen).toHavePathname('/');
});

describe('the drawings', () => {
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  afterEach(() => act(async () => Dimensions.set(initial)));
  const textScale = (fontScale: number) =>
    act(async () => {
      const window = { width: 360, height: 780, scale: 2, fontScale };
      Dimensions.set({ window, screen: window });
    });
  const drawingsIn = (element: ReturnType<typeof screen.getByText>) =>
    (JSON.stringify(element.toJSON()).match(/"bbWidth"/g) ?? []).length;

  it('are a pen and a wave on a plan, and the wave leaves its room to large text', async () => {
    await textScale(1);
    await open();
    const card = () => screen.getByRole('button', { name: PLAN });
    expect(card()).toHaveProp('accessibilityHint', 'Edit or delete this plan');
    expect(drawingsIn(card())).toBe(2);
    await textScale(2);
    expect(drawingsIn(card())).toBe(1);
  });

  it('are an icon beside each reason, in the list and in the editor', async () => {
    await textScale(1);
    await open();
    // With the chevron.
    for (const name of ['Sleep better', 'Read at night']) {
      expect(drawingsIn(screen.getByRole('button', { name }))).toBe(2);
    }
    await press('Add a reason');
    const presets = screen.getAllByRole('radio');
    expect(presets).toHaveLength(6);
    expect(presets.map(drawingsIn)).toEqual(presets.map(() => 1));
  });
});

describe('a reason being written', () => {
  const field = () => screen.getByLabelText('Write my own');

  async function write(place: { y: number; height: number }) {
    const places = fakePlaces(place);
    await open();
    await press('Read at night');
    await writeIn(field(), 13);
    await pass();
    return places;
  }

  it('keeps its end above the keyboard, until the field is left', async () => {
    const place = { y: 700, height: 59 };
    const { scrollTo, shown } = await write(place);
    expect(scrollTo).toHaveBeenLastCalledWith(shown);
    scrollTo.mockClear();
    await fireEvent(field(), 'blur', { nativeEvent: {} });
    await fireEvent(scrollOf(field()), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 280, height: 200 } },
    });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  // From under the field, the scroll goes up just enough for the last line and what is under it.
  it.each([
    ['ios', 18],
    ['android', 12],
  ] as const)('shows its last line whole on %s', async (os, under) => {
    jest.replaceProperty(Platform, 'OS', os);
    const { scrollTo } = await write({ y: 700, height: 59 });
    await fireEvent(scrollOf(field()), 'scroll', {
      nativeEvent: { contentOffset: { x: 0, y: 1_000 } },
    });
    await fireEvent(field(), 'selectionChange', {
      nativeEvent: { selection: { start: 13, end: 13 } },
    });
    const line = LINE_SHARE * typography.row.fontSize * Dimensions.get('window').fontScale;
    const { y } = scrollTo.mock.lastCall?.[0] as { y: number };
    expect(y).toBeCloseTo(759 - line - under);
  });
});
