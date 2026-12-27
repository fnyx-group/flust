import { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';

import { useMotion } from '@/features/shared/use-motion';
import { cruise, durations } from '@/ui/motion';

const SWELL_MS = 35_000;
// To gain its speed, and to lose it.
const SETTLE_MS = 7_000;
// Two.
const TURNS = (SWELL_MS - SETTLE_MS) / durations.swell;
const travelled = cruise(SETTLE_MS / SWELL_MS);

// A movement that repeats, from 0 to 1 at each turn. It leaves from rest when its screen comes into
// view and comes back to rest by itself, for the battery. Stopped in the middle, it stays where it
// is, out of sight, and leaves from there, so that nothing jumps when the screen is back.
export function useSwell(): Animated.AnimatedModulo {
  const motion = useMotion();
  const [turns] = useState(() => new Animated.Value(0));
  const [phase] = useState(() => Animated.modulo(turns, 1));
  const reached = useRef(0);
  useEffect(() => {
    if (motion === 'still') {
      turns.setValue(0);
      reached.current = 0;
    }
    if (motion !== 'moving') return;
    const from = reached.current;
    // A whole number of turns is the shape at rest.
    const to = Math.round(from + TURNS);
    const startedAt = performance.now();
    const swell = Animated.timing(turns, {
      toValue: to,
      duration: SWELL_MS,
      easing: travelled,
      useNativeDriver: true,
    });
    swell.start();
    return () => {
      swell.stop();
      // The native side leaves again from where it stopped. The time says where that is, close enough
      // to choose the next whole number. Asking it for the value would not do: on Android, the
      // question is not sent as long as nothing moves.
      const share = Math.min(1, (performance.now() - startedAt) / SWELL_MS);
      reached.current = from + (to - from) * travelled(share);
    };
  }, [motion, turns]);
  return phase;
}
