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

// The number inside the streak ring shrinks with its digits so that it stays inside the ring.
// Hours never pass two digits, and their minutes go on a line of their own.
export type CounterSize = 'large' | 'medium' | 'small';

export type HoursAndMinutes = { hours: number; minutes: number };

export function streakStart(journey: Journey): Timestamp {
  return journey.lapses.at(-1) ?? journey.start;
}

export function currentStreakMs(journey: Journey, now: Timestamp): number {
  return elapsedMs(streakStart(journey), now);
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

export function counterSize(display: StreakDisplay): CounterSize {
  if (display.unit === 'hours') return 'large';
  const digits = String(display.days).length;
  if (digits <= 2) return 'large';
  if (digits === 3) return 'medium';
  return 'small';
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
