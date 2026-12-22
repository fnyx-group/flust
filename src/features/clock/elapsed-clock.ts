import { MS_PER_SECOND } from '@/domain/time';
import { createTickClock, type ClockDeps, type TickClock } from '@/features/clock/minute-clock';

export type ElapsedClockDeps = ClockDeps & {
  // Only moves forward, whatever is done to the phone's date and time.
  monotonicNow(): number;
  // The monotonic clock keeps running while the phone sleeps, so the wall clock is never read.
  readonly monotonicCountsSleep?: boolean;
};

// Null when the clock cannot be read: the iOS one answers 0 on an error. Counted from, a 0 would
// make the phone's whole uptime pass at the next reading.
export function readMonotonic(deps: Pick<ElapsedClockDeps, 'monotonicNow'>): number | null {
  try {
    const now = deps.monotonicNow();
    return Number.isFinite(now) && now > 0 ? now : null;
  } catch {
    return null;
  }
}

// A clock whose `now()` is the time elapsed since it was created, ticking on its whole periods.
// In the foreground it follows the monotonic clock, so setting the phone's time neither freezes
// nor skips it. The monotonic clock can stop while the phone sleeps, so the first reading after a
// return from the background counts the wall clock's gap when it is longer; a wall clock moved
// back meanwhile leaves the monotonic gap. A monotonic clock that counts sleep needs neither.
// While the monotonic clock cannot be read, the time stands still. The next good reading counts
// from the last good one, all of it real time, or starts the count when there was none.
export function createElapsedClock(
  deps: ElapsedClockDeps,
  periodMs: number = MS_PER_SECOND,
): TickClock {
  let elapsed = 0;
  let lastMonotonic = readMonotonic(deps);
  let lastWall = deps.now();
  let wasInBackground = false;
  let resumed = false;

  function read(): number {
    const monotonic = readMonotonic(deps);
    if (monotonic === null) return elapsed;
    const wall = deps.now();
    if (lastMonotonic !== null) {
      const monotonicGap = Math.max(0, monotonic - lastMonotonic);
      const wallGap = resumed && deps.monotonicCountsSleep !== true ? wall - lastWall : 0;
      elapsed += Math.max(monotonicGap, wallGap);
    }
    resumed = false;
    lastMonotonic = monotonic;
    lastWall = wall;
    return elapsed;
  }

  return createTickClock(0, periodMs, {
    now: read,
    setTimer: deps.setTimer,
    watchActivity(listener) {
      return deps.watchActivity((activity) => {
        if (activity === 'background') wasInBackground = true;
        if (activity === 'foreground' && wasInBackground) {
          wasInBackground = false;
          resumed = true;
        }
        listener(activity);
      });
    },
  });
}
