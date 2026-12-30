import { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';

import { curves } from '@/ui/motion';

// A value that goes to `target`, in `duration` milliseconds when it may move, and at once otherwise.
// The native side plays it. Asked for another place on its way, it goes on from where it is.
export function useFollowing(target: number, duration: number, moves: boolean): Animated.Value {
  const [value] = useState(() => new Animated.Value(target));
  const settled = useRef<number | null>(target);
  useEffect(() => {
    if (settled.current === target) return;
    settled.current = null;
    const going = Animated.timing(value, {
      toValue: target,
      // Not `setValue`: the end of a movement that was stopped would come after it.
      duration: moves ? duration : 0,
      easing: curves.out,
      useNativeDriver: true,
    });
    going.start(({ finished }) => {
      if (finished) settled.current = target;
    });
    return () => going.stop();
  }, [duration, moves, target, value]);
  return value;
}
