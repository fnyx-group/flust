import { addLapse, type AddLapseError, type Journey } from '@/domain/journey';
import { localToUtc, utcToLocal, type UtcOffsetAt } from '@/domain/local-time';
import { samePlan, type Plan } from '@/domain/onboarding';
import type { PlaceId, RiskMomentId } from '@/domain/presets';
import type { PlanEntry } from '@/domain/profile';
import {
  rankProgress,
  ranksToKeep,
  sealStanding,
  type KeptRanks,
  type Rank,
  type RankId,
} from '@/domain/ranks';
import { err, ok, type Result } from '@/domain/result';
import { clampStart, type TimeBounds } from '@/domain/start-point';
import { streakDisplay, streakStart, totalCleanDays, type StreakDisplay } from '@/domain/streak';
import {
  elapsedMs,
  floorToMinute,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  type Timestamp,
} from '@/domain/time';

// The optional answers of the lapse screen. The context uses the risk moment ids, like the
// onboarding and the future check-in, so patterns can be matched across them.
export type LapseDetails = {
  readonly place: PlaceId | null;
  readonly context: readonly RiskMomentId[];
};

export const NO_DETAILS: LapseDetails = { place: null, context: [] };

// Kept with the lapse so that undoing it can put the previous plan back. `previous` is null when
// no plan could be read before the lapse: undoing it then removes the plan the lapse added.
// `planId` is the row the lapse wrote, null when it is unknown.
export type PlanChange = {
  readonly previous: Plan | null;
  readonly next: Plan;
  readonly planId: number | null;
};

export type PlanRestore =
  | { readonly kind: 'write'; readonly id: number; readonly plan: Plan }
  | { readonly kind: 'remove'; readonly id: number };

// A stored lapse. `recordedAt` is when it was logged, which can be later than `at` when it is
// backdated; lapses stored before it existed have none.
export type LapseRecord = {
  readonly id: number;
  readonly at: Timestamp;
  readonly recordedAt: Timestamp | null;
};

export type LogLapseError = AddLapseError | 'lapse-before-last';

export type LapseSummary = {
  readonly totalCleanDays: number;
  readonly endedStreak: StreakDisplay;
  readonly rank: Rank | null;
  // The yearly seal of Ocean, kept like the rank, or null before Ocean.
  readonly seal: number | null;
};

export const SUPPORT_WINDOW_MS = 6 * MS_PER_HOUR;

const MIN_UNDO_WINDOW_MS = MS_PER_HOUR;

const DEFAULT_EARLIER_MS = MS_PER_HOUR;

export function hasDetails(details: LapseDetails): boolean {
  return details.place !== null || details.context.length > 0;
}

// A lapse can be backdated, but never before the last one: the streak that just ended starts
// there.
export function logLapse(
  journey: Journey,
  at: Timestamp,
  now: Timestamp,
): Result<Journey, LogLapseError> {
  const added = addLapse(journey, at, now);
  if (!added.ok) return added;
  const last = journey.lapses.at(-1);
  if (last !== undefined && at < last) return err('lapse-before-last');
  return added;
}

// From a minute after the start of the current streak to now, in whole minutes like the start
// picker: a lapse at the very start of the streak would end a streak of nothing. Null until the
// clock is past that first minute, including when it is behind the streak start: only now can
// be chosen then.
export function lapseBounds(journey: Journey, now: Timestamp): TimeBounds | null {
  const min = streakStart(journey) + MS_PER_MINUTE;
  const max = floorToMinute(now);
  return max < min ? null : { min, max };
}

export function defaultEarlierLapse(bounds: TimeBounds): Timestamp {
  return clampStart(bounds.max - DEFAULT_EARLIER_MS, bounds);
}

// Computed with the lapse at its chosen time, so a backdated lapse shows the total it really
// leaves. The rank and the seal are those of before the lapse, which keeps them (ranksToKeep).
export function lapseSummary(
  journey: Journey,
  at: Timestamp,
  unlockedRanks: readonly RankId[],
  now: Timestamp,
  announcedSeal = 0,
): Result<LapseSummary, LogLapseError> {
  const after = logLapse(journey, at, now);
  if (!after.ok) return err(after.error);
  const total = totalCleanDays(after.value, now);
  const totalBefore = totalCleanDays(journey, now);
  const progress = rankProgress(unlockedRanks, totalBefore);
  return ok({
    totalCleanDays: total,
    endedStreak: streakDisplay(elapsedMs(streakStart(journey), at)),
    rank: progress.current,
    seal:
      progress.current !== null && progress.next === null
        ? sealStanding(totalBefore, announcedSeal).year
        : null,
  });
}

// What logging a lapse must store so that no rank and no seal goes down (ranksToKeep).
export function ranksKeptByLapse(
  journey: Journey,
  at: Timestamp,
  unlockedRanks: readonly RankId[],
  announcedSeal: number,
  now: Timestamp,
): KeptRanks {
  const after = logLapse(journey, at, now);
  if (!after.ok) return { ranks: [], seal: null };
  return ranksToKeep(
    totalCleanDays(journey, now),
    totalCleanDays(after.value, now),
    unlockedRanks,
    announcedSeal,
  );
}

// The hours after a lapse is logged, when no unlock screen shows and no reminder is suggested.
export function inSupportWindow(record: LapseRecord | null, now: Timestamp): boolean {
  if (record === null || record.recordedAt === null) return false;
  return withinWindow(record.recordedAt, record.recordedAt + SUPPORT_WINDOW_MS, now);
}

// Until the local midnight after it was logged, and never less than an hour.
export function undoDeadline(recordedAt: Timestamp, offsetAt: UtcOffsetAt): Timestamp {
  const { year, month, day } = utcToLocal(recordedAt, offsetAt);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const midnight = localToUtc(
    {
      year: next.getUTCFullYear(),
      month: next.getUTCMonth() + 1,
      day: next.getUTCDate(),
      hour: 0,
      minute: 0,
    },
    offsetAt,
  );
  const endOfDay = midnight.ok ? midnight.value : recordedAt;
  return Math.max(endOfDay, recordedAt + MIN_UNDO_WINDOW_MS);
}

// 'just-logged' in the hours after it was logged, when nobody doubts which lapse it is. 'still-to-come'
// while the lapse is later than the phone's time. Logged with the clock ahead, it stops the streak and
// refuses any other lapse until real time reaches it, so it can be undone all that time. But when it
// is the clock that is behind now, it is a true lapse, maybe an old one: the person must see which.
export type UndoOffer = 'just-logged' | 'still-to-come';

export function undoOffer(
  record: LapseRecord | null,
  now: Timestamp,
  offsetAt: UtcOffsetAt,
): UndoOffer | null {
  if (record === null) return null;
  const { at, recordedAt } = record;
  if (recordedAt !== null && withinWindow(recordedAt, undoDeadline(recordedAt, offsetAt), now)) {
    return 'just-logged';
  }
  return at > now ? 'still-to-come' : null;
}

// `plans` are the readable plans as stored now. The plan in place before the lapse comes back only
// if the row the lapse wrote still holds the plan it set: a plan edited or removed since then is
// the user's newer choice. The row is found by id, never by position, so removing or adding other
// plans meanwhile changes nothing, and no other row is ever touched. A plan the lapse added is only
// removed while another plan remains, so there is always one to show. When another plan already
// holds the previous one, writing it back would list it twice, so the lapse's row goes instead.
export function planToRestore(
  change: PlanChange | null,
  plans: readonly PlanEntry[],
): PlanRestore | null {
  if (change === null) return null;
  const target = plans.find((entry) => entry.id === change.planId);
  if (target === undefined || !samePlan(change.next, target.plan)) return null;
  const others = plans.filter((entry) => entry.id !== target.id);
  const { previous } = change;
  if (previous !== null && !others.some((entry) => samePlan(entry.plan, previous))) {
    return { kind: 'write', id: target.id, plan: previous };
  }
  return others.length > 0 ? { kind: 'remove', id: target.id } : null;
}

// A clock set back by more than the window's length ends it, so a lapse logged while the clock
// was far ahead never keeps the window open for days once the clock is corrected.
function withinWindow(start: Timestamp, end: Timestamp, now: Timestamp): boolean {
  return now < end && now > start - (end - start);
}
