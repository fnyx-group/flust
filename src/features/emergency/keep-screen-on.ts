import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useId } from 'react';

import { countdownMs } from '@/domain/urge';
import { useClock } from '@/features/clock/clock-context';
import { useInView } from '@/features/shared/use-motion';

// The time of the countdown of an urge, on every screen that uses this. After it the flower goes on, but
// a phone put down would stay lit for good.
function isRunning(elapsed: number): boolean {
  return countdownMs(elapsed) > 0;
}

// Reads the clock of the screen, not the one of the breath, which starts again with each rhythm.
// Holds back the phone's own sleep while that screen is seen, and gives it back in every other case:
// at the end of that time, and when the component goes away, by a way out or an error. A phone
// that refuses keeps its usual sleep: the breathing goes on without it.
export function KeepScreenOn(): null {
  // One tag for each screen: the urge screen can open over another one that breathes, whose release may
  // come after. The development build of Expo has its own tag too.
  const tag = `breathing-${useId()}`;
  const inView = useInView();
  const running = useClock(isRunning);
  const on = inView && running;
  useEffect(() => {
    if (!on) return;
    activateKeepAwakeAsync(tag).catch(() => undefined);
    return () => {
      deactivateKeepAwake(tag).catch(() => undefined);
    };
  }, [on, tag]);
  return null;
}
