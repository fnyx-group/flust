import type { ClockReading } from '@/domain/filter-request';
import { continuousClockDeps } from '@/features/clock/continuous-clock';
import { readMonotonic } from '@/features/clock/elapsed-clock';
import { flustPrivacy } from '@/features/shared/flust-privacy';

// Where the clocks stand, for the filter delay (docs/decisions/0040-filter-delay.md). The boot
// count comes from modules/flust-privacy on Android; anything else reads as unknown. Null when the
// elapsed clock cannot be read, so that a request is neither saved nor counted with a wrong time.
export function readFilterClock(): ClockReading | null {
  const elapsed = readMonotonic(continuousClockDeps);
  if (elapsed === null) return null;
  return { wall: Date.now(), elapsed: Math.floor(elapsed), boot: readBoot() };
}

function readBoot(): number | null {
  try {
    const boot = flustPrivacy?.bootCount?.();
    return typeof boot === 'number' && Number.isSafeInteger(boot) && boot >= 0 ? boot : null;
  } catch {
    return null;
  }
}
