import { isOneOf } from '@/domain/guards';
import { MS_PER_MINUTE, type Timestamp } from '@/domain/time';

// Weakening the filter waits 20 minutes, then asks once more and expires if no one answers within
// 10 minutes (docs/decisions/0040-filter-delay.md). Strengthening it is immediate.
export const FILTER_WAIT_MS = 20 * MS_PER_MINUTE;
export const FILTER_CONFIRM_MS = 10 * MS_PER_MINUTE;

export const FILTER_REQUEST_KINDS = ['filter', 'youtube'] as const;
export type FilterRequestKind = (typeof FILTER_REQUEST_KINDS)[number];
export const isFilterRequestKind = isOneOf(FILTER_REQUEST_KINDS);

// One countdown over the wait and the confirmation window together: the request asks for
// confirmation once only the window is left, and expires at zero.
export type FilterRequest = { readonly kind: FilterRequestKind } & Waiting;

// Any request that waits by these rules, such as one to unblock apps (domain/app-blocks.ts).
export type Waiting = { readonly leftMs: number };

export type FilterRequestPhase =
  | { readonly phase: 'waiting'; readonly waitMs: number }
  | { readonly phase: 'confirm'; readonly confirmMs: number }
  | { readonly phase: 'expired' };

export const FULL_REQUEST_MS = FILTER_WAIT_MS + FILTER_CONFIRM_MS;

// Turning the filter off replaces a request about YouTube strict, with a full wait of its own.
export function requestWeakening(kind: FilterRequestKind): FilterRequest {
  return { kind, leftMs: FULL_REQUEST_MS };
}

export function requestPhase(request: Waiting): FilterRequestPhase {
  if (request.leftMs <= 0) return { phase: 'expired' };
  if (request.leftMs <= FILTER_CONFIRM_MS) return { phase: 'confirm', confirmMs: request.leftMs };
  return { phase: 'waiting', waitMs: request.leftMs - FILTER_CONFIRM_MS };
}

// Time only ever moves the request forward.
export function elapseRequest<T extends Waiting>(request: T, ms: number): T {
  return { ...request, leftMs: Math.max(0, request.leftMs - Math.max(0, ms)) };
}

// Where the clocks stood when a request was read or saved. `elapsed` is the phone's elapsed time
// since boot, which sleep does not stop and the date settings do not move; `boot` counts the
// phone's boots, null where the platform does not say, as on iOS.
export type ClockReading = {
  readonly wall: Timestamp;
  readonly elapsed: number;
  readonly boot: number | null;
};

export type SavedRequest<T extends Waiting> = {
  readonly request: T;
  readonly at: ClockReading;
};

// The time that passed since a request was saved: `least` is certain and shortens the wait,
// `most` may have passed and can only end the request sooner.
export type TimeSinceSaved = { readonly least: number; readonly most: number };

// Within the same boot, the elapsed clock alone counts, so changing the date or restarting the app
// changes nothing. After a reboot, the time since boot counts, never more than the wall clock
// moved: the time the phone was off is never credited, and a userspace reboot, which counts a boot
// but keeps the elapsed clock running, does not credit the whole uptime.
export function timeSinceSaved(saved: ClockReading, now: ClockReading): TimeSinceSaved {
  if (saved.boot === null || now.boot === null) return timeWithoutBootCount(saved, now);
  const passed = saved.boot === now.boot ? now.elapsed - saved.elapsed : timeSinceBoot(saved, now);
  return { least: passed, most: passed };
}

// An elapsed clock behind the saved one started again after the save, so all it shows has passed
// since. Otherwise the phone may have rebooted or not, and the difference has passed either way.
// If it did reboot, more has passed, which only the date can tell: `most` counts it as after a
// known reboot (docs/decisions/0040-filter-delay.md, update of 2026-12-22).
function timeWithoutBootCount(saved: ClockReading, now: ClockReading): TimeSinceSaved {
  const least = now.elapsed < saved.elapsed ? now.elapsed : now.elapsed - saved.elapsed;
  return { least, most: Math.max(least, timeSinceBoot(saved, now)) };
}

function timeSinceBoot(saved: ClockReading, now: ClockReading): number {
  return Math.min(now.elapsed, Math.max(0, now.wall - saved.wall));
}

// The wait ends on the time that certainly passed. The request expires, and its window runs, on
// the time that may have passed, so an old request never stays open to confirmation.
export function resumeRequest<T extends Waiting>(saved: SavedRequest<T>, now: ClockReading): T {
  const { least, most } = timeSinceSaved(saved.at, now);
  const certain = elapseRequest(saved.request, least);
  const latest = elapseRequest(saved.request, most);
  const stillWaiting = requestPhase(certain).phase === 'waiting';
  return stillWaiting && requestPhase(latest).phase !== 'expired' ? certain : latest;
}
