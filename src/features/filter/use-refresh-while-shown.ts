import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import { watchFilterStatus } from '@/features/filter/filter-changes';
import { useFocusEffect } from '@/features/navigation/use-focus-effect';

const POLL_MS = 2000;
const LATE_MS = 5000;

export const isAway = (state: string | null | undefined) =>
  state === 'background' || state === 'inactive';

type ShownStatus = {
  // Takes what is known now.
  readonly read: () => void;
  // The same, and asks for a new reading, which says so once it ends.
  readonly refresh: () => void;
  // Whether what shows may soon be out of date by itself.
  readonly late: boolean;
  readonly poll?: boolean;
};

// Reads a status of the filter or of the blocked apps again when the screen comes into focus, when
// flust comes back to the foreground, since it changes from the system settings, and on
// filterStatusChanged. `poll` also takes it every two seconds, and one that may be late is asked for
// again every five.
export function useRefreshWhileShown({ read, refresh, late, poll = false }: ShownStatus) {
  useEffect(() => watchFilterStatus(read), [read]);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      const timer = poll ? setInterval(read, POLL_MS) : null;
      return () => {
        subscription.remove();
        if (timer !== null) clearInterval(timer);
      };
    }, [poll, read, refresh]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!late) return;
      let away = isAway(AppState.currentState);
      const subscription = AppState.addEventListener('change', (state) => {
        away = isAway(state);
      });
      const timer = setInterval(() => {
        if (!away) refresh();
      }, LATE_MS);
      return () => {
        subscription.remove();
        clearInterval(timer);
      };
    }, [late, refresh]),
  );
}
