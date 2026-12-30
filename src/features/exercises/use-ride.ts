import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useDrawings } from '@/features/shared/use-drawings';
import type { Motion } from '@/features/shared/use-motion';
import { FAST_DRAWING, SLOW_DRAWING } from '@/ui/motion';
import type { RideSheet } from '@/ui/ride-veils';
import { WAVE_AWAKE_SECONDS } from '@/ui/wave-life';
import {
  isRideAtRest,
  nextRide,
  onTheCrest,
  RIDE_MARGIN,
  rideSheet,
  type RideMotion,
} from '@/ui/wave-motion';
import { WAVE_WIDTH, type Size } from '@/ui/wave-path';

// After a frame that took longer, the ball goes on from where it was rather than jump.
const LONGEST_SECONDS = 0.1;

// The wave that shows with Reduce Motion on, in seconds of movement.
const STILL_AT = 1;

type Ride = {
  readonly ride: SharedValue<RideMotion>;
  readonly sheet: RideSheet;
  // Where the ball goes, from the left edge of the wave, or null once the finger has left it.
  readonly steer: (x: number | null) => void;
};

// `alone` moves and rests as the other waves do (useLivingWave): a minute after the last change.
// `goes on` never rests, and `rests` slows down now, whatever moved it.
export type RideLife = 'alone' | 'goes on' | 'rests';

type RideOptions = Size & {
  // How high the wave goes, up to 1.
  rise: number;
  life: RideLife;
};

// The wave of "Surfer l'envie", as high as `rise` says, and the ball on it. With Reduce Motion on, the
// wave is still and the ball is only moved by the finger.
export function useRide(motion: Motion, { rise, width, height, life }: RideOptions): Ride {
  const still = motion === 'still';
  const sheet = useMemo(() => rideSheet({ width, height }), [width, height]);
  const [first] = useState(() =>
    onTheCrest({ moved: still ? STILL_AT : 0, rise, x: WAVE_WIDTH / 2 }, sheet),
  );
  const ride = useSharedValue<RideMotion>(first);
  const finger = useSharedValue<number | null>(null);
  const asked = useSharedValue({ rise, sheet });
  // What the next drawing starts with, as in useLivingWave.
  const starts = useSharedValue<Partial<RideMotion> | null>(null);
  const goesOn = useSharedValue(life === 'goes on');
  const lastX = useRef(WAVE_WIDTH / 2);
  const touched = useRef(false);

  // Added to what the next drawing already starts with, such as the rest that a pause asks for.
  const startWith = useCallback(
    (more: Partial<RideMotion>) => {
      starts.modify((others) => {
        'worklet';
        return { ...others, ...more };
      });
    },
    [starts],
  );

  const next = useCallback(
    (seconds: number) => {
      'worklet';
      const to = asked.get();
      const held = finger.get();
      const after = nextRide(
        { ...ride.get(), ...starts.get(), ...(goesOn.get() && { awake: WAVE_AWAKE_SECONDS }) },
        { ...to, finger: held },
        Math.min(seconds, LONGEST_SECONDS),
      );
      starts.set(null);
      ride.set(after);
      if (isRideAtRest(after, to.rise)) return null;
      // Under a finger, a ball that lags behind is seen.
      return held === null ? SLOW_DRAWING : FAST_DRAWING;
    },
    [asked, finger, goesOn, ride, starts],
  );
  const wake = useDrawings(motion, next);

  useEffect(() => {
    asked.set({ rise, sheet });
    goesOn.set(life === 'goes on');
    if (motion === 'still') {
      ride.set(onTheCrest({ moved: STILL_AT, rise, x: lastX.current }, sheet));
    }
    if (motion !== 'moving') return;
    startWith({ awake: life === 'rests' ? 0 : WAVE_AWAKE_SECONDS });
    wake();
  }, [asked, goesOn, life, motion, ride, rise, sheet, startWith, wake]);

  useEffect(() => {
    if (motion !== 'moving') return;
    return () => {
      // Out of sight: it will leave from rest, for as long as the first time.
      touched.current = false;
      finger.set(null);
      startWith({ pace: 0 });
    };
  }, [finger, motion, startWith]);

  const steer = useCallback(
    (x: number | null) => {
      const to = x === null ? null : Math.min(WAVE_WIDTH - RIDE_MARGIN, Math.max(RIDE_MARGIN, x));
      if (to !== null) lastX.current = to;
      if (motion === 'still' && to !== null) {
        ride.set(onTheCrest({ moved: STILL_AT, rise, x: to }, sheet));
      }
      if (motion !== 'moving') return;
      finger.set(to);
      const comes = to !== null && !touched.current;
      touched.current = to !== null;
      if (!comes) return;
      startWith({ awake: WAVE_AWAKE_SECONDS });
      wake();
    },
    [finger, motion, ride, rise, sheet, startWith, wake],
  );
  return { ride, sheet, steer };
}
