import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

import { countdownMs } from '@/domain/urge';
import { useClock } from '@/features/clock/clock-context';
import { useInView } from '@/features/shared/use-motion';

// Its own, since the development build of Expo keeps the screen on under another tag.
const TAG = 'breathing';

// After the countdown the flower goes on, but a phone put down would stay lit for good.
function isRunning(elapsed: number): boolean {
  return countdownMs(elapsed) > 0;
}

// Reads the clock of the urge screen, not the one of the breath, which starts again with each rhythm.
// Holds back the phone's own sleep while that screen is seen, and gives it back in every other case:
// at the end of the countdown, and when the component goes away, by a way out or an error. A phone
// that refuses keeps its usual sleep: the breathing goes on without it.
export function KeepScreenOn(): null {
  const inView = useInView();
  const running = useClock(isRunning);
  const on = inView && running;
  useEffect(() => {
    if (!on) return;
    activateKeepAwakeAsync(TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(TAG).catch(() => undefined);
    };
  }, [on]);
  return null;
}
