import { useEffect, useRef, type ComponentProps } from 'react';

import { Button } from '@/ui/button';

// How long without a tap before the button answers.
export const DELIBERATE_MS = 1000;

// For an action that a screen may put right where a button of the screen before it was. A press
// within a second of the button showing, or of an earlier press, does nothing: repeated taps meant
// for the button before never go through, however many they are.
export function DeliberateButton({ onPress, ...props }: ComponentProps<typeof Button>) {
  // Until it has shown, no press counts.
  const quietSince = useRef(Infinity);

  useEffect(() => {
    quietSince.current = performance.now();
  }, []);

  function press() {
    const now = performance.now();
    const deliberate = now - quietSince.current >= DELIBERATE_MS;
    quietSince.current = now;
    if (deliberate) onPress();
  }

  return <Button {...props} onPress={press} />;
}
