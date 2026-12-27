import type { Journey } from '@/domain/journey';
import {
  elapsedMs,
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  wholeDays,
  type Timestamp,
} from '@/domain/time';

// Every function taking `now` expects a valid timestamp (see isValidTimestamp): NaN is not
// checked and propagates to the result.

export type StreakDisplay =
  { unit: 'hours'; hours: number; minutes: number } | { unit: 'days'; days: number };

// What the counter of home and the statistics say of the streak in progress. 'clock-behind' is when
// the phone's time is before the start of the streak: any count would be false. 'starting' is the
// first minute of a journey without a lapse.
export type CurrentStreak = StreakDisplay | { unit: 'starting' } | { unit: 'clock-behind' };

export type HoursAndMinutes = { hours: number; minutes: number };

export function streakStart(journey: Journey): Timestamp {
  return journey.lapses.at(-1) ?? journey.start;
}

export function currentStreakMs(journey: Journey, now: Timestamp): number {
  return elapsedMs(streakStart(journey), now);
}

export function isClockBehind(journey: Journey, now: Timestamp): boolean {
  return now < streakStart(journey);
}

export function currentStreak(journey: Journey, now: Timestamp): CurrentStreak {
  if (isClockBehind(journey, now)) return { unit: 'clock-behind' };
  const ms = currentStreakMs(journey, now);
  if (journey.lapses.length === 0 && ms < MS_PER_MINUTE) return { unit: 'starting' };
  return streakDisplay(ms);
}

export function longestStreakMs(journey: Journey, now: Timestamp): number {
  return Math.max(...segmentsMs(journey, now));
}

// Each segment counts its own whole days, so a lapse costs at most the partial day it interrupts.
export function totalCleanDays(journey: Journey, now: Timestamp): number {
  return segmentsMs(journey, now).reduce((total, segment) => total + wholeDays(segment), 0);
}

export function streakDisplay(streakMs: number): StreakDisplay {
  const ms = Math.max(0, streakMs);
  if (ms >= MS_PER_DAY) return { unit: 'days', days: wholeDays(ms) };
  return {
    unit: 'hours',
    hours: Math.floor(ms / MS_PER_HOUR),
    minutes: Math.floor((ms % MS_PER_HOUR) / MS_PER_MINUTE),
  };
}

// Rounded up to the minute, unlike the elapsed time, so that elapsed and remaining always add up:
// 7 h 40 elapsed shows 16 h 20 left even 30 seconds into that minute.
export function remainingParts(ms: number): HoursAndMinutes {
  const minutes = Math.ceil(Math.max(0, ms) / MS_PER_MINUTE);
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

// One streak: from the start or a lapse to the next lapse, or to now for the last one.
export type StreakSegment = { readonly start: Timestamp; readonly end: Timestamp };

// Points are capped at now so that lapses logged while the clock was ahead add no time.
export function streakSegments(journey: Journey, now: Timestamp): StreakSegment[] {
  let previous = Math.min(journey.start, now);
  return [...journey.lapses, now].map((point) => {
    const start = previous;
    const end = Math.min(point, now);
    previous = end;
    return { start, end };
  });
}

function segmentsMs(journey: Journey, now: Timestamp): number[] {
  return streakSegments(journey, now).map((segment) => elapsedMs(segment.start, segment.end));
}
