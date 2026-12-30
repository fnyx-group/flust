import { useCallback, useEffect, useRef } from 'react';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useDrawings } from '@/features/shared/use-drawings';
import type { Motion } from '@/features/shared/use-motion';
import { FAST_DRAWING, SLOW_DRAWING } from '@/ui/motion';
import { NO_PRESS } from '@/ui/wave';
import {
  isAtRest,
  nextWave,
  WAVE_AWAKE_SECONDS,
  type Finger,
  type WaveMotion,
} from '@/ui/wave-motion';

// After a frame that took longer, the wave goes on from where it was rather than jump.
const LONGEST_SECONDS = 0.1;

type LivingWaveOptions = {
  // Where the shape that shows with Reduce Motion on is, in seconds of movement.
  stillAt?: number;
  // Whether it already moves when it first shows, rather than leave from rest.
  arrivesMoving?: boolean;
  // For how long the lines go fast enough to be drawn twice as often, in seconds of movement.
  fastUntil?: number;
};

export type LivingWave = {
  readonly wave: SharedValue<WaveMotion>;
  // Parts the lines there, or closes them again.
  readonly touch: (finger: Finger) => void;
};

// A wave that moves by itself while it is in view, then rests, until a finger or a return wakes it
// (WAVE_AWAKE_SECONDS). Stopped in the middle, it leaves again from where it was.
export function useLivingWave(
  motion: Motion,
  { stillAt = 0, arrivesMoving = false, fastUntil = 0 }: LivingWaveOptions = {},
): LivingWave {
  const wave = useSharedValue<WaveMotion>({
    moved: motion === 'still' ? stillAt : 0,
    pace: arrivesMoving ? 1 : 0,
    awake: WAVE_AWAKE_SECONDS,
    press: NO_PRESS,
  });
  const finger = useSharedValue<Finger>(null);
  const touched = useRef(false);
  // What the next drawing starts with. Reading the wave from here to change it would make JavaScript
  // wait for the UI thread.
  const starts = useSharedValue<Partial<WaveMotion> | null>(null);

  const next = useCallback(
    (seconds: number) => {
      'worklet';
      const after = nextWave(
        { ...wave.get(), ...starts.get() },
        finger.get(),
        Math.min(seconds, LONGEST_SECONDS),
      );
      starts.set(null);
      wave.set(after);
      if (isAtRest(after)) return null;
      return after.moved < fastUntil ? FAST_DRAWING : SLOW_DRAWING;
    },
    [fastUntil, finger, starts, wave],
  );

  useEffect(() => {
    if (motion === 'still') {
      wave.set({ moved: stillAt, pace: 0, awake: WAVE_AWAKE_SECONDS, press: NO_PRESS });
    }
    if (motion !== 'moving') return;
    return () => {
      // Out of sight: it will leave from rest, for as long as the first time.
      touched.current = false;
      finger.set(null);
      starts.set({ pace: 0, awake: WAVE_AWAKE_SECONDS });
    };
  }, [finger, motion, starts, stillAt, wave]);

  const wake = useDrawings(motion, next);

  const touch = useCallback(
    (to: Finger) => {
      if (motion !== 'moving') return;
      finger.set(to);
      const comes = to !== null && !touched.current;
      touched.current = to !== null;
      if (!comes) return;
      // Even a tap over before the next frame wakes the wave.
      starts.set({ awake: WAVE_AWAKE_SECONDS });
      wake();
    },
    [finger, motion, starts, wake],
  );
  return { wave, touch };
}
