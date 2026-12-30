import { isOneOf } from '@/domain/guards';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/domain/time';

// The time someone gives themselves before deciding anything. It is not how long an urge lasts, which
// nobody can tell them (docs/product/features.md).
export const COUNTDOWN_MS = 20 * MS_PER_MINUTE;

export const URGE_OUTCOMES = ['held', 'lapse', 'closed'] as const;

export type UrgeOutcome = (typeof URGE_OUTCOMES)[number];

export const isUrgeOutcome = isOneOf(URGE_OUTCOMES);

export type MinutesAndSeconds = { readonly minutes: number; readonly seconds: number };

// Computed from the time elapsed since the screen opened, never from the wall clock, so moving
// the clock neither freezes nor skips it.
export function countdownMs(elapsed: number): number {
  return Math.min(COUNTDOWN_MS, Math.max(0, COUNTDOWN_MS - elapsed));
}

// Rounded up to the second, so the countdown shows 20:00 when it opens and 00:00 only at the end.
export function countdownParts(ms: number): MinutesAndSeconds {
  const seconds = Math.ceil(Math.max(0, ms) / MS_PER_SECOND);
  return { minutes: Math.floor(seconds / 60), seconds: seconds % 60 };
}
