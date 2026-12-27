import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { EMPTY_DRAFT } from '@/domain/onboarding';
import { err } from '@/domain/result';
import { MS_PER_DAY } from '@/domain/time';
import type { UrgeVisit } from '@/features/emergency/urge-visit';
import { handOffVisit } from '@/features/emergency/visit-handoff';
import { LapseScreen } from '@/features/lapse/lapse-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { SessionContext, type Session } from '@/features/session/session-context';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { journeyOf, unwrap } from '@test/arbitraries';
import { fakePlaces, writeIn } from '@test/fakes/fake-places';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';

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
      lapse: LapseScreen,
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
  ['Skip the questions', 'lapse'],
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
