import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { defaultEarlierLapse, lapseBounds } from '@/domain/lapse';
import { EMPTY_DRAFT } from '@/domain/onboarding';
import { err } from '@/domain/result';
import { MS_PER_DAY, MS_PER_HOUR } from '@/domain/time';
import type { UrgeVisit } from '@/features/emergency/urge-visit';
import { handOffVisit } from '@/features/emergency/visit-handoff';
import { LapseScreen } from '@/features/lapse/lapse-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { SessionContext, type Session } from '@/features/session/session-context';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { journeyOf, unwrap } from '@test/arbitraries';
import { pressAtOnce } from '@test/at-once';
import { fakePlaces, writeIn } from '@test/fakes/fake-places';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';
import { systemBack, withSystemBack } from '@test/system-back';

// The lapse screen over the real database and navigation: what it saves, and when.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 1_000 } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const NOW = Date.UTC(2026, 11, 18, 21, 14);
const journey = journeyOf(NOW - 12 * MS_PER_DAY);
const english = createI18n('en');
const lock = { locked: false } as LockApi;
const setLapses = jest.fn();
const session: Session = {
  journey,
  draft: EMPTY_DRAFT,
  unlockedRanks: [],
  announcedSeal: 0,
  latestLapse: null,
  checkIns: [],
  lowMoodDismissedDay: null,
  setJourney: jest.fn(),
  setLapses,
  announceUnlock: () => false,
  announceSeal: () => false,
  setCheckIn: jest.fn(),
  dismissLowMood: jest.fn(),
};
let storage: Storage;

const SAVE = 'Save';
const FAILED = "That wasn't saved. Try again.";

const pass = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(500);
  });

async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await pass();
}

function Root() {
  return (
    <I18nextProvider i18n={english}>
      <LockContext value={lock}>
        <StorageContext value={storage}>
          <SessionContext value={session}>
            <Stack screenOptions={{ headerShown: false }} />
          </SessionContext>
        </StorageContext>
      </LockContext>
    </I18nextProvider>
  );
}

async function open(visit?: string) {
  await renderRouter(
    {
      _layout: { unstable_settings: { anchor: 'index' }, default: Root },
      index: () => null,
      lapse: withSystemBack(LapseScreen),
    },
    { initialUrl: visit === undefined ? '/lapse' : `/lapse?visit=${visit}` },
  );
  await pass();
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  setLapses.mockClear();
  const phone = createFakeStorage();
  storage = unwrap(await openStorage(phone.deps));
  await seedJourney(phone, journey);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('saves the place, then closes', async () => {
  const record = jest.spyOn(storage.lapses, 'record');
  await open();
  await press('Where, Optional');
  await fireEvent.press(screen.getByRole('radio', { name: 'Bathroom' }));
  await pass();
  expect(screen.getByRole('button', { name: 'Where, Bathroom' })).toBeOnTheScreen();
  await press(SAVE);
  expect(record).toHaveBeenCalledTimes(1);
  expect(record.mock.calls[0]?.[0].details).toEqual({ place: 'bathroom', context: [] });
  expect(setLapses).toHaveBeenCalledTimes(1);
  expect(screen).toHavePathname('/');
});

it('saves the context', async () => {
  const record = jest.spyOn(storage.lapses, 'record');
  await open();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Stress' }));
  await press(SAVE);
  expect(record.mock.calls[0]?.[0].details).toEqual({ place: null, context: ['stress'] });
});

it('keeps every moment when they are tapped faster than the screen is drawn', async () => {
  const record = jest.spyOn(storage.lapses, 'record');
  await open();
  const moment = (name: string) => screen.getByRole('checkbox', { name });
  await pressAtOnce(moment('Stress'), moment('Boredom'));
  await press(SAVE);
  expect(record.mock.calls[0]?.[0].details).toEqual({
    place: null,
    context: ['stress', 'boredom'],
  });
});

describe('the last choice before "Save", not drawn yet', () => {
  const save = () => screen.getByRole('button', { name: SAVE, includeHiddenElements: true });
  const radio = (name: string) => screen.getByRole('radio', { name });

  it('is saved for the context, the time and the plan', async () => {
    const record = jest.spyOn(storage.lapses, 'record');
    await open();
    await pressAtOnce(
      screen.getByRole('checkbox', { name: 'Stress' }),
      radio('Earlier'),
      radio('I go out for a ten-minute walk'),
      save(),
    );
    await pass();
    expect(record.mock.calls[0]?.[0]).toMatchObject({
      at: expect.any(Number),
      details: { context: ['stress'] },
      plan: { action: { kind: 'preset', id: 'walk-ten-minutes' } },
    });
    expect(record.mock.calls[0]?.[0].at).toBeLessThan(NOW);
  });

  it('is saved for the place', async () => {
    const record = jest.spyOn(storage.lapses, 'record');
    await open();
    await press('Where, Optional');
    await pressAtOnce(radio('Bathroom'), save());
    await pass();
    expect(record.mock.calls[0]?.[0].details).toMatchObject({ place: 'bathroom' });
  });
});

// How far the time that was saved is from the one "Earlier" starts with.
function hoursBeforeDefault(at = 0) {
  const earlier = defaultEarlierLapse(lapseBounds(journey, NOW) ?? { min: 0, max: 0 });
  return Math.round((earlier - at) / MS_PER_HOUR);
}

it('goes back to the last time picked, through "Now" and "Earlier"', async () => {
  const record = jest.spyOn(storage.lapses, 'record');
  await open();
  const choose = async (name: string) => {
    await fireEvent.press(screen.getByRole('radio', { name }));
    await pass();
  };
  await choose('Earlier');
  await fireEvent.press(screen.getByLabelText('One hour earlier', { includeHiddenElements: true }));
  await pass();
  await choose('Now');
  await choose('Earlier');
  await press(SAVE);
  expect(hoursBeforeDefault(record.mock.calls[0]?.[0].at)).toBe(1);
});

it.each([
  ['a day, then an hour', [/December 15/, /One hour earlier/]],
  ['an hour, then a day', [/One hour earlier/, /December 15/]],
])('moves the time by %s, before the first one is drawn', async (_, names) => {
  const record = jest.spyOn(storage.lapses, 'record');
  await open();
  await fireEvent.press(screen.getByRole('radio', { name: 'Earlier' }));
  await pass();
  await pressAtOnce(
    ...names.map((name) => screen.getByLabelText(name, { includeHiddenElements: true })),
  );
  await press(SAVE);
  expect(hoursBeforeDefault(record.mock.calls[0]?.[0].at)).toBe(3 * 24 + 1);
});

it('says that a save failed, stays open, and saves at the next try', async () => {
  const record = jest.spyOn(storage.lapses, 'record').mockResolvedValueOnce(err('storage-failed'));
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await open();
  await press(SAVE);
  expect(screen.getByRole('alert')).toHaveTextContent(FAILED);
  expect(announce).toHaveBeenCalledWith(FAILED);
  expect(screen).toHavePathname('/lapse');
  expect(setLapses).not.toHaveBeenCalled();
  await press(SAVE);
  expect(record).toHaveBeenCalledTimes(2);
  expect(screen).toHavePathname('/');
});

// Both taps reach the same render, before the button is drawn as disabled.
it('saves once when the button is tapped twice at once', async () => {
  const record = jest.spyOn(storage.lapses, 'record');
  await open();
  const { onClick } = screen.getByRole('button', { name: SAVE }).props as {
    onClick: (event: object) => void;
  };
  await act(async () => {
    onClick({});
    onClick({});
  });
  await pass();
  expect(record).toHaveBeenCalledTimes(1);
});

it.each([
  [SAVE, 'lapse'],
  ['Back', 'closed'],
])('ends the visit of the urge screen left by "%s" as %s', async (name, outcome) => {
  const finish = jest.fn<Promise<void>, Parameters<UrgeVisit['finish']>>(async () => undefined);
  await open(handOffVisit({ finish }));
  await press(name);
  // Only the first outcome of a visit counts.
  expect(finish.mock.calls[0]).toEqual([outcome, expect.any(Number)]);
});

it('keeps the action being written above the keyboard', async () => {
  const { scrollTo, shown } = fakePlaces({ y: 1_400, height: 59 });
  await open();
  await writeIn(screen.getByLabelText('Something else'), 0);
  await pass();
  expect(scrollTo).toHaveBeenLastCalledWith(shown);
});

describe('an action that was written', () => {
  const ACTION = 'I call my brother';
  const write = async (text: string) => {
    const field = screen.getByLabelText('Something else');
    await fireEvent(field, 'focus', { nativeEvent: {} });
    await fireEvent.changeText(field, text);
    await pass();
  };
  const asks = () => screen.queryByText('Leave without saving?') !== null;

  it('is not lost without asking', async () => {
    const finish = jest.fn<Promise<void>, Parameters<UrgeVisit['finish']>>(async () => undefined);
    await open(handOffVisit({ finish }));
    await write(ACTION);
    await press('Back');
    expect(asks()).toBe(true);
    expect(screen.getByText('What you wrote will be lost.')).toBeOnTheScreen();
    await press('Keep writing');
    expect(asks()).toBe(false);
    expect(screen).toHavePathname('/lapse');
    expect(screen.getByLabelText('Something else')).toHaveProp('value', ACTION);
    expect(finish).not.toHaveBeenCalled();
    // The back of the system, by its button or its gesture.
    await systemBack();
    await pass();
    await press("Don't save");
    expect(screen).toHavePathname('/');
    expect(finish.mock.calls).toEqual([['closed', expect.any(Number)]]);
    expect(setLapses).not.toHaveBeenCalled();
  });

  it('is saved without a question', async () => {
    const record = jest.spyOn(storage.lapses, 'record');
    await open();
    await write(ACTION);
    await press(SAVE);
    expect(asks()).toBe(false);
    expect(screen).toHavePathname('/');
    expect(record.mock.calls[0]?.[0].plan?.action).toEqual({ kind: 'custom', text: ACTION });
  });

  // Whether something was written or not.
  it.each([null, ACTION])('cannot be left while the save runs (%s)', async (text) => {
    let saved: () => void = () => undefined;
    const { record } = storage.lapses;
    jest.spyOn(storage.lapses, 'record').mockImplementation(async (lapse) => {
      await new Promise<void>((resolve) => (saved = resolve));
      return record(lapse);
    });
    await open();
    if (text !== null) await write(text);
    await press(SAVE);
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    await systemBack();
    await pass();
    expect(screen).toHavePathname('/lapse');
    expect(asks()).toBe(false);
    saved();
    await pass();
    expect(screen).toHavePathname('/');
    expect(setLapses).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['nothing was written', async () => undefined],
    [
      'the text was erased again',
      async () => {
        await write(ACTION);
        await write('');
      },
    ],
    [
      'only choices were made',
      async () => fireEvent.press(screen.getByRole('checkbox', { name: 'Stress' })),
    ],
  ])('asks nothing when %s', async (_, answer) => {
    await open();
    await answer();
    await press('Back');
    expect(screen).toHavePathname('/');
  });
});
