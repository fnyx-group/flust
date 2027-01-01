import { Stack, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Dimensions, Platform } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { parseCustomText } from '@/domain/custom-text';
import type { Reason } from '@/domain/onboarding';
import { err, ok } from '@/domain/result';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { PlanScreen } from '@/features/profile/plan-screen';
import { ReasonScreen } from '@/features/profile/reason-screen';
import { ReasonsAndPlansScreen } from '@/features/profile/reasons-and-plans-screen';
import { onReminderSyncRequest } from '@/features/reminders/sync-requests';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { LINE_SHARE } from '@/ui/keyboard-screen';
import { typography } from '@/ui/theme';
import { unwrap } from '@test/arbitraries';
import { pressAtOnce } from '@test/at-once';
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
  const planned = jest.fn();
  const stop = onReminderSyncRequest(planned);
  await open();
  await press('Boredom', 'checkbox');
  expect((await stored()).riskMoments).toEqual(['boredom']);
  expect(screen.getByRole('checkbox', { name: 'Boredom' })).toBeChecked();
  // Some moments have a reminder: it follows at once, not at the next return to the app.
  expect(planned).toHaveBeenCalledTimes(1);
  jest.spyOn(storage.profile, 'saveRiskMoments').mockResolvedValueOnce(err('storage-failed'));
  await press('Stress', 'checkbox');
  expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
  expect(screen.getByRole('checkbox', { name: 'Stress' })).not.toBeChecked();
  expect(planned).toHaveBeenCalledTimes(1);
  stop();
});

// The next read of the list gives what is stored now, and only when the test says so.
async function holdNextRead() {
  const before = unwrap(await storage.profile.loadEntries());
  let land = (): void => undefined;
  const held = new Promise<void>((resolve) => (land = resolve));
  jest.spyOn(storage.profile, 'loadEntries').mockImplementationOnce(async () => {
    await held;
    return ok(before);
  });
  return () => act(async () => land());
}

it('keeps a moment chosen while the list is read again on return', async () => {
  await open();
  await press('Read at night');
  expect(screen).toHavePathname('/reason');
  const land = await holdNextRead();
  await press('Back');
  expect(screen).toHavePathname('/');
  await press('Boredom', 'checkbox');
  await land();
  expect(screen.getByRole('checkbox', { name: 'Boredom' })).toBeChecked();
  await press('Stress', 'checkbox');
  expect((await stored()).riskMoments).toEqual(['stress', 'boredom']);
});

it('keeps a moment chosen while the list is read again after a failed save', async () => {
  await open();
  const land = await holdNextRead();
  jest.spyOn(storage.profile, 'saveRiskMoments').mockResolvedValueOnce(err('storage-failed'));
  await press('Boredom', 'checkbox');
  await press('Stress', 'checkbox');
  await land();
  expect(screen.getByRole('checkbox', { name: 'Stress' })).toBeChecked();
  await press('The weekend', 'checkbox');
  expect((await stored()).riskMoments).toEqual(['stress', 'boredom', 'weekend']);
});

const moment = (name: string) => screen.getByRole('checkbox', { name });

describe('moments tapped faster than the screen is drawn', () => {
  const tapTwo = async () => {
    await pressAtOnce(moment('Stress'), moment('Boredom'));
    await pass();
  };

  it('are all kept, on screen and in storage', async () => {
    await open();
    await pressAtOnce(moment('Stress'), moment('Boredom'), moment('The weekend'));
    await pass();
    for (const name of ['Stress', 'Boredom', 'The weekend']) expect(moment(name)).toBeChecked();
    expect((await stored()).riskMoments).toEqual(['stress', 'boredom', 'weekend']);
  });

  it('are all kept when only the first save fails', async () => {
    await open();
    jest.spyOn(storage.profile, 'saveRiskMoments').mockResolvedValueOnce(err('storage-failed'));
    await tapTwo();
    expect(moment('Stress')).toBeChecked();
    expect(moment('Boredom')).toBeChecked();
    expect((await stored()).riskMoments).toEqual(['stress', 'boredom']);
    // The second save holds the first choice too.
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('do not come back with the next one when no save went through', async () => {
    await open();
    jest
      .spyOn(storage.profile, 'saveRiskMoments')
      .mockResolvedValueOnce(err('storage-failed'))
      .mockResolvedValueOnce(err('storage-failed'));
    await tapTwo();
    expect(moment('Stress')).not.toBeChecked();
    expect(moment('Boredom')).not.toBeChecked();
    await press('The weekend', 'checkbox');
    expect((await stored()).riskMoments).toEqual(['weekend']);
  });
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

  it.each([
    [PLAN, 'I go out for a ten-minute walk'],
    ['Sleep better', 'Sleep better'],
  ])('opens on its own editor: %s', async (row, choice) => {
    await open();
    await press(row);
    expect(screen.getByRole('radio', { name: choice })).toBeChecked();
  });

  it.each([
    [OTHER, 'Call Camille'],
    ['Read at night', 'Read at night'],
  ])('opens on its own editor, with its text: %s', async (row, text) => {
    await open();
    await press(row);
    expect(screen.getByDisplayValue(text)).toBeOnTheScreen();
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
  await fireEvent.changeText(screen.getByLabelText('Write another reason'), 'Read in bed');
  jest.spyOn(storage.profile, 'saveReason').mockResolvedValueOnce(err('storage-failed'));
  await press('Save');
  expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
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

it('shows a plan as its condition over its action, read as one sentence', async () => {
  await open();
  const plan = screen.getByRole('button', { name: PLAN });
  expect(plan).toHaveProp('accessibilityHint', 'Edit or delete this plan');
  expect(plan).toHaveTextContent(/^If stress builds up/);
});

describe('a reason being written', () => {
  const field = () => screen.getByLabelText('Write another reason');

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
