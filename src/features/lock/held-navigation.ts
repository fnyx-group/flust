import { MS_PER_MINUTE } from '@/domain/time';
import { continuousClockDeps } from '@/features/clock/continuous-clock';
import { readMonotonic } from '@/features/clock/elapsed-clock';
import type { OutsideRoute } from '@/features/navigation/outside-route';

// How long a tap from outside flust still says what the person wants. After that, someone who left
// the lock screen and comes back finds flust as it was. A notification tap that starts a locked
// flust is not held here: it comes without its time, and opens its screen whenever flust is unlocked.
const TAP_LASTS_MS = 5 * MS_PER_MINUTE;

type Held = { readonly route: OutsideRoute; readonly tappedAt: number | null };

// Where to go once the app is unlocked, for a tap on a notification or on the action of the icon
// that arrived while it was locked. Module state, shared by the tap listeners and the navigation that
// follows the unlock. Only the latest is kept: it is what the person asked for last. It is for this
// unlock alone: one that no screen took is dropped, and would open at the next one otherwise.
let locked = false;
let held: Held | null = null;
const listeners = new Set<() => void>();

// On the clock of the lock's wait, which the date of the phone does not move. Null when it cannot be
// read: the tap then counts, since what it asks for matters more.
const now = () => readMonotonic(continuousClockDeps);

export function isRecentTap(tappedAt: number | null): boolean {
  const at = now();
  return at === null || tappedAt === null || at - tappedAt <= TAP_LASTS_MS;
}

export function setLocked(value: boolean): void {
  locked = value;
  if (value) return;
  if (held !== null) for (const listener of listeners) listener();
  held = null;
}

export function isLocked(): boolean {
  return locked;
}

export function hold(route: OutsideRoute, tappedAt: number | null = now()): void {
  held = { route, tappedAt };
}

export function takeHeld(): OutsideRoute | null {
  const tap = held;
  held = null;
  return tap !== null && isRecentTap(tap.tappedAt) ? tap.route : null;
}

export function onReleased(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
