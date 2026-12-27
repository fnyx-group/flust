import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';

import { nativeClockDeps } from '@/features/clock/native-clock';
import { useLock } from '@/features/lock/lock-context';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';

// 'unknown' until the Reduce Motion setting is read, which takes a moment: nothing moves yet.
// 'still' with Reduce Motion on: a drawing shows its fixed picture.
// 'paused' while nobody sees the screen: under another one, under the lock, or in the background.
export type Motion = 'unknown' | 'moving' | 'paused' | 'still';

// Whether a drawing may move now.
export function useMotion(): Motion {
  const reduceMotion = useReduceMotion();
  const focused = useIsFocused();
  const { locked } = useLock();
  const away = useAway();
  if (reduceMotion === null) return 'unknown';
  if (reduceMotion) return 'still';
  return focused && !locked && !away ? 'moving' : 'paused';
}

function useAway(): boolean {
  const [away, setAway] = useState(false);
  useEffect(
    () => nativeClockDeps.watchActivity((activity) => setAway(activity === 'background')),
    [],
  );
  return away;
}
