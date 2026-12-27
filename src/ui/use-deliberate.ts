import { useEffect, useRef } from 'react';

// How long without a tap before the control answers.
export const DELIBERATE_MS = 1000;

// For an action that a screen may put right where a control of the screen before it was. A press
// within a second of the control showing, or of an earlier press, does nothing: repeated taps meant
// for the one before never go through, however many they are.
export function useDeliberate(action: () => void): () => void {
  // Until it has shown, no press counts.
  const quietSince = useRef(Infinity);

  useEffect(() => {
    quietSince.current = performance.now();
  }, []);

  return () => {
    const now = performance.now();
    const deliberate = now - quietSince.current >= DELIBERATE_MS;
    quietSince.current = now;
    if (deliberate) action();
  };
}
