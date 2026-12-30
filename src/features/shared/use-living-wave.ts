import { useCallback, useEffect } from 'react';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useDrawings } from '@/features/shared/use-drawings';
import type { Motion } from '@/features/shared/use-motion';
import { FAST_DRAWING, SLOW_DRAWING } from '@/ui/motion';
import {
  isAtRest,
  nextWave,
  runsFast,
  tapWave,
  WAVE_AWAKE_SECONDS,
  type Going,
  type WaveMotion,
  type WaveTap,
} from '@/ui/wave-life';

// After a frame that took longer, the wave goes on from where it was rather than jump.
const LONGEST_SECONDS = 0.1;

type LivingWaveOptions = {
  // Where the shape that shows with Reduce Motion on is, in seconds of movement.
  stillAt?: number;
  // Whether it already moves when it first shows, rather than leave from rest.
  arrivesMoving?: boolean;
  // For how long the wave goes fast enough to be drawn twice as often, in seconds of movement.
  fastUntil?: number;
};

type Place = Pick<WaveTap, 'x' | 'y'>;

export type LivingWave = {
  readonly wave: SharedValue<WaveMotion>;
  // Answers a tap there, and wakes the wave.
  readonly tap: (place: Place) => void;
};

const restingAt = (moved: number, pace: number): WaveMotion => ({
  moved,
  pace,
  awake: WAVE_AWAKE_SECONDS,
  rush: 0,
  taps: [],
});

// A wave that moves by itself while it is in view, then rests, until a tap or a return wakes it
// (WAVE_AWAKE_SECONDS). Stopped in the middle, it leaves again from where it was.
export function useLivingWave(
  motion: Motion,
  { stillAt = 0, arrivesMoving = false, fastUntil = 0 }: LivingWaveOptions = {},
): LivingWave {
  const wave = useSharedValue(restingAt(motion === 'still' ? stillAt : 0, arrivesMoving ? 1 : 0));
  // What the next drawing starts with, and the taps that came since the last one. Reading the wave from
  // here to change it would make JavaScript wait for the UI thread.
  const starts = useSharedValue<Partial<Going> | null>(null);
  const came = useSharedValue<readonly Place[]>([]);

  const next = useCallback(
    (seconds: number) => {
      'worklet';
      let before: WaveMotion = { ...wave.get(), ...starts.get() };
      for (const place of came.get()) before = tapWave(before, place);
      const after = nextWave(before, Math.min(seconds, LONGEST_SECONDS));
      starts.set(null);
      came.set([]);
      wave.set(after);
      if (isAtRest(after)) return null;
      return after.moved < fastUntil || runsFast(after) ? FAST_DRAWING : SLOW_DRAWING;
    },
    [came, fastUntil, starts, wave],
  );

  useEffect(() => {
    if (motion === 'still') wave.set(restingAt(stillAt, 0));
    if (motion !== 'moving') return;
    // Out of sight: it will leave from rest, for as long as the first time, and a tap that no drawing
    // has answered yet is forgotten.
    return () => {
      starts.set({ pace: 0, awake: WAVE_AWAKE_SECONDS });
      came.set([]);
    };
  }, [came, motion, starts, stillAt, wave]);

  const wake = useDrawings(motion, next);

  const tap = useCallback(
    (place: Place) => {
      if (motion !== 'moving') return;
      came.modify((places) => {
        'worklet';
        return [...places, place];
      });
      wake();
    },
    [came, motion, wake],
  );
  return { wave, tap };
}
