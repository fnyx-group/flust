import { useCallback, useRef } from 'react';

import { useFocusEffect } from '@/features/navigation/use-focus-effect';

// Reads each time the screen comes into focus, and again when the function it returns is called.
// Only the latest read reaches `onRead`, and none does once the screen is left, whichever of the
// two started it. Give it callbacks from useCallback: another one reads again.
export function useFocusRead<T>(read: () => Promise<T>, onRead: (result: T) => void): () => void {
  // The number of the read that may land. Leaving the screen moves it on, so that none may.
  const turn = useRef(0);

  const load = useCallback(() => {
    turn.current += 1;
    const own = turn.current;
    void read().then((result) => {
      if (own === turn.current) onRead(result);
    });
  }, [read, onRead]);

  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        turn.current += 1;
      };
    }, [load]),
  );

  return load;
}
