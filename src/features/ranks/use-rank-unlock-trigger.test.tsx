import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useMemo, useState } from 'react';
import { Text } from 'react-native';

import type { LapseRecord } from '@/domain/lapse';
import type { RankId } from '@/domain/ranks';
import { MS_PER_DAY, MS_PER_HOUR } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { createUnlockAnnouncer } from '@/features/ranks/unlock-announcer';
import { useRankUnlockTrigger } from '@/features/ranks/use-rank-unlock-trigger';
import { SessionContext, type Session } from '@/features/session/session-context';
import { journeyOf } from '@test/arbitraries';

// Home reduced to the trigger, over the real navigation, clock and announcer.

const NOW = Date.UTC(2026, 11, 28, 12);
const journey = journeyOf(NOW - 3 * MS_PER_DAY - MS_PER_HOUR);
const persisted: (readonly RankId[])[] = [];

const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(500);
  });

type Phone = { locked?: boolean; latestLapse?: LapseRecord | null };

async function openHome({ locked = false, latestLapse = null }: Phone = {}) {
  function Root() {
    const [isLocked, change] = useState(locked);
    const [unlockedRanks, setUnlocked] = useState<readonly RankId[]>([]);
    const [announcer] = useState(() =>
      createUnlockAnnouncer({
        persist: async (ids) => void persisted.push(ids),
        addToSession: setUnlocked,
      }),
    );
    const session = {
      journey,
      unlockedRanks,
      announceUnlock: announcer.announce,
      announceSeal: () => false,
    } as Partial<Session> as Session;
    return (
      <LockContext value={{ locked: isLocked } as LockApi}>
        <SessionContext value={session}>
          <Text onPress={() => change(false)}>Unlock</Text>
          <Slot />
        </SessionContext>
      </LockContext>
    );
  }
  function Home() {
    const clock = useMemo(() => createMinuteClock(journey.start, nativeClockDeps), []);
    return (
      <ClockContext value={clock}>
        <Trigger latestLapse={latestLapse} />
      </ClockContext>
    );
  }
  await renderRouter(
    { _layout: Root, index: Home, 'rank-unlocked': () => null },
    { initialUrl: '/' },
  );
  await settle();
}

function Trigger({ latestLapse }: { latestLapse: LapseRecord | null }) {
  useRankUnlockTrigger(journey, [], 0, latestLapse);
  return null;
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  persisted.length = 0;
});
afterEach(() => jest.useRealTimers());

it('shows a rank reached, once, and records it', async () => {
  await openHome();
  expect(screen).toHavePathname('/rank-unlocked');
  expect(persisted).toEqual([['novice', 'apprentice']]);
});

// Recorded behind the lock, it would count as shown to a person who has seen nothing.
it('waits for the unlock before it records or shows a rank', async () => {
  await openHome({ locked: true });
  expect(screen).toHavePathname('/');
  expect(persisted).toEqual([]);

  await fireEvent.press(screen.getByText('Unlock'));
  await settle();
  expect(screen).toHavePathname('/rank-unlocked');
  expect(persisted).toEqual([['novice', 'apprentice']]);
});

it('waits for the hours after a lapse to pass', async () => {
  const at = NOW - 2 * MS_PER_DAY;
  await openHome({ latestLapse: { id: 1, at, recordedAt: NOW } });
  expect(screen).toHavePathname('/');
  expect(persisted).toEqual([]);
});
