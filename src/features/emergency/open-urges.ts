import { countdownMs } from '@/domain/urge';
import { continuousClockDeps } from '@/features/clock/continuous-clock';
import { readMonotonic } from '@/features/clock/elapsed-clock';

type OpenUrge = {
  // On the clock that keeps running while the phone sleeps. The countdown on the screen catches up
  // only once flust is in front, which is after the tap that asks. Null for the calm screen, which has
  // no countdown.
  readonly openedAt: number | null;
  // Puts a new urge screen in front, and takes this one away wherever it is.
  readonly replace: () => void;
};

// The urge screens that are open, and the calm screens after them, by the key of their route.
const open = new Map<string, OpenUrge>();

export const readUrgeClock = () => readMonotonic(continuousClockDeps);

export function registerUrge(key: string, urge: OpenUrge): () => void {
  open.set(key, urge);
  return () => open.delete(key);
}

// False for a screen that is not known, or when the clock cannot be read: it then stays.
export function isUrgeOver(key: string): boolean {
  const openedAt = open.get(key)?.openedAt ?? null;
  const now = readUrgeClock();
  return openedAt !== null && now !== null && countdownMs(now - openedAt) === 0;
}

export function replaceUrge(key: string): void {
  open.get(key)?.replace();
}
