import { useRef, useState } from 'react';

// What the last step waits for: the system, asked for a protection, or the end of the onboarding.
type UnderWay = 'asking' | 'finishing';

// One waits for the other, so that the onboarding never ends without an answer still to come. The
// ref tells it before it is drawn: two taps can come before the first one is.
export function useUnderWay() {
  const turn = useRef<{ readonly what: UnderWay } | null>(null);
  const [underWay, setUnderWay] = useState<UnderWay | null>(null);

  return {
    underWay,
    isFinishing: () => turn.current?.what === 'finishing',
    // Gives what ends it, or null when something is under way already.
    start(what: UnderWay): (() => void) | null {
      if (turn.current !== null) return null;
      const mine = { what };
      turn.current = mine;
      setUnderWay(what);
      return () => {
        if (turn.current !== mine) return;
        turn.current = null;
        setUnderWay(null);
      };
    },
  };
}
