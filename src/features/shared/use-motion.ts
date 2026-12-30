import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { nativeClockDeps } from '@/features/clock/native-clock';
import { useLock } from '@/features/lock/lock-context';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';

// 'unknown' until the Reduce Motion setting is read, which takes a moment: nothing moves yet.
// 'still' with Reduce Motion on: a drawing shows its fixed picture.
// 'paused' while nobody sees the screen: under another one, under the lock, or in the background.
export type Motion = 'unknown' | 'moving' | 'paused' | 'still';

// Whether a drawing may move now.
export function useMotion(): Motion {
  return useMotionWhile(useInView());
}

// The same for the lock, which is over every screen and is none of them.
export function useLockMotion(): Motion {
  return useMotionWhile(!useAway());
}

function useMotionWhile(inView: boolean): Motion {
  const reduceMotion = useReduceMotion();
  if (reduceMotion === null) return 'unknown';
  if (reduceMotion) return 'still';
  return inView ? 'moving' : 'paused';
}

// Whether the person sees the screen: not under another one, under the lock, or in the background.
export function useInView(): boolean {
  const focused = useIsFocused();
  const { locked } = useLock();
  const away = useAway();
  return focused && !locked && !away;
}

// 'inactive' is not away, as for the changes that nativeClockDeps gives: the screen still shows.
const inBackground = () => AppState.currentState === 'background';

// Tells it now, since it may have changed after the first drawing, then at each change.
function watchAway(listener: (away: boolean) => void): () => void {
  const stop = nativeClockDeps.watchActivity((activity) => listener(activity === 'background'));
  listener(inBackground());
  return stop;
}

// The lock screen can take the place of the cover while flust is still in the background.
function useAway(): boolean {
  const [away, setAway] = useState(inBackground);
  useEffect(() => watchAway(setAway), []);
  return away;
}
