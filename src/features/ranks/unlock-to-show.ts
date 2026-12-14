import type { Journey } from '@/domain/journey';
import { inSupportWindow, type LapseRecord } from '@/domain/lapse';
import {
  pendingSeal,
  pendingUnlock,
  sealToAnnounce,
  type PendingSeal,
  type PendingUnlock,
  type RankId,
} from '@/domain/ranks';
import type { Timestamp } from '@/domain/time';

// A rank to show, with the yearly seal reached at the same time if any, or a seal alone.
export type UnlockToShow =
  | { readonly kind: 'rank'; readonly pending: PendingUnlock; readonly seal: number | null }
  | { readonly kind: 'seal'; readonly pending: PendingSeal };

// No unlock screen in the hours after a lapse is logged: the rank is kept, shown on the badge at
// once, and announced when that window ends. A seal waits in the same way. A seal reached with a
// rank, which can only be Free soul, is named on the rank's screen rather than shown after it.
export function unlockToShow(
  journey: Journey,
  unlockedRanks: readonly RankId[],
  announcedSeal: number,
  latestLapse: LapseRecord | null,
  now: Timestamp,
): UnlockToShow | null {
  if (inSupportWindow(latestLapse, now)) return null;
  const rank = pendingUnlock(journey, unlockedRanks, now);
  if (rank !== null) {
    const seal = sealToAnnounce(rank.totalCleanDays, announcedSeal);
    return { kind: 'rank', pending: rank, seal: seal?.year ?? null };
  }
  const seal = pendingSeal(journey, unlockedRanks, announcedSeal, now);
  return seal === null ? null : { kind: 'seal', pending: seal };
}

// Shown values are rebuilt on each tick: the same unlock compares equal, so the trigger's effect
// does not run again for it.
export function sameUnlockToShow(a: UnlockToShow | null, b: UnlockToShow | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.kind === 'seal' || b.kind === 'seal') {
    return (
      a.kind === b.kind &&
      a.pending.totalCleanDays === b.pending.totalCleanDays &&
      seal(a) === seal(b)
    );
  }
  return (
    a.pending.unlock.highest === b.pending.unlock.highest &&
    a.pending.unlock.others.length === b.pending.unlock.others.length &&
    a.pending.totalCleanDays === b.pending.totalCleanDays &&
    a.seal === b.seal
  );
}

function seal(show: UnlockToShow): number | null {
  return show.kind === 'seal' ? show.pending.year : show.seal;
}
