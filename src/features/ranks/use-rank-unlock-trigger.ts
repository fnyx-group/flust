import { useRouter, useIsFocused } from 'expo-router';
import { useEffect } from 'react';

import type { Journey } from '@/domain/journey';
import type { LapseRecord } from '@/domain/lapse';
import type { RankId } from '@/domain/ranks';
import { useClock } from '@/features/clock/clock-context';
import { useLock } from '@/features/lock/lock-context';
import { toSealParams, toUnlockParams } from '@/features/ranks/unlock-params';
import { sameUnlockToShow, unlockToShow } from '@/features/ranks/unlock-to-show';
import { useSession } from '@/features/session/session-context';

// Checked on each tick of the home clock, which also ticks when the app returns to the
// foreground, and whenever Home gets the focus back. Only while Home is focused, so the unlock
// screen never covers the emergency screen or another tab, and waits for the navigation that
// follows the onboarding to settle. Held during the hours after a lapse (see unlockToShow), and
// while the app is locked, so a rank or a yearly seal is recorded and shown only once the person
// is back in. Once recorded, the screen has to open, so this takes the plain router: the one of the
// screens (use-router.ts) drops what comes just after a tap.
export function useRankUnlockTrigger(
  journey: Journey,
  unlockedRanks: readonly RankId[],
  announcedSeal: number,
  latestLapse: LapseRecord | null,
) {
  const router = useRouter();
  const { announceUnlock, announceSeal } = useSession();
  const { locked } = useLock();
  const focused = useIsFocused();
  const show = useClock(
    (now) => unlockToShow(journey, unlockedRanks, announcedSeal, latestLapse, now),
    sameUnlockToShow,
  );

  useEffect(() => {
    if (!focused || locked || show === null) return;
    if (show.kind === 'seal') {
      if (!announceSeal(show.pending.year)) return;
      router.push({
        pathname: '/rank-unlocked',
        params: toSealParams(show.pending.year, show.pending.totalCleanDays),
      });
      return;
    }
    const { highest, others } = show.pending.unlock;
    const ids = [...others, highest].map((rank) => rank.id);
    if (!announceUnlock(ids)) return;
    if (show.seal !== null) announceSeal(show.seal);
    router.push({
      pathname: '/rank-unlocked',
      params: toUnlockParams(ids, show.pending.totalCleanDays, show.seal),
    });
  }, [focused, locked, show, announceUnlock, announceSeal, router]);
}
