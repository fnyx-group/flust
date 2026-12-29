import { useCallback, useEffect, useRef } from 'react';
import { useFrameCallback, useSharedValue, type FrameInfo } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Motion } from '@/features/shared/use-motion';

// The frames of a phone do not come at exact times: one that comes a little early is not skipped.
const EARLY_SECONDS = 0.004;
// After a frame that took longer, the drawing goes on from where it was rather than jump.
const LONGEST_SECONDS = 0.1;

// A worklet that prepares the next drawing, `seconds` after the last one. It returns how long to wait
// before the one after it, in seconds, or null to rest.
export type NextDrawing = (seconds: number) => number | null;

// Calls `next` for each drawing, on the UI thread, while `motion` lets it move, and not on each frame
// of the screen: a drawing costs far more than a frame that changes nothing. Once `next` rests, no
// frame is asked for until the function returned here is called, or until the screen is back in view.
export function useDrawings(motion: Motion, next: NextDrawing): () => void {
  const waited = useSharedValue(0);
  const wait = useSharedValue(0);
  // Which start the frames belong to, so that a rest that was on its way as a finger came does not
  // stop them.
  const started = useSharedValue(0);
  const lastStart = useRef(0);
  const stop = useRef<() => void>(() => undefined);

  const rest = useCallback((start: number) => {
    if (start === lastStart.current) stop.current();
  }, []);

  const onFrame = useCallback(
    ({ timeSincePreviousFrame }: FrameInfo) => {
      'worklet';
      if (wait.get() === Infinity) return;
      const seconds = waited.get() + (timeSincePreviousFrame ?? 0) / 1000;
      if (seconds + EARLY_SECONDS < wait.get()) {
        waited.set(seconds);
        return;
      }
      waited.set(0);
      const pause = next(Math.min(seconds, LONGEST_SECONDS));
      // The frames go on until JavaScript stops them, and draw nothing.
      wait.set(pause ?? Infinity);
      if (pause === null) scheduleOnRN(rest, started.get());
    },
    [next, rest, started, wait, waited],
  );
  const frames = useFrameCallback(onFrame, false);

  const start = useCallback(() => {
    lastStart.current += 1;
    started.set(lastStart.current);
    waited.set(0);
    wait.set(0);
    frames.setActive(true);
  }, [frames, started, wait, waited]);

  useEffect(() => {
    stop.current = () => frames.setActive(false);
    if (motion !== 'moving') return;
    start();
    return () => frames.setActive(false);
  }, [motion, frames, start]);

  return start;
}
