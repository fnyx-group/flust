import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import {
  filterView,
  isFilterRunning,
  mayBeLate,
  type AppFilterStatus,
} from '@/domain/filter-state';
import { watchFilterStatus } from '@/features/filter/filter-changes';
import { filterFailures } from '@/features/filter/filter-failures';
import { useAppFilter } from '@/features/filter/use-app-filter';
import { useFocusEffect } from '@/features/navigation/use-focus-effect';
import { useStorage } from '@/features/storage/storage-context';

const POLL_MS = 2000;
const LATE_MS = 5000;

export const isAway = (state: string | null | undefined) =>
  state === 'background' || state === 'inactive';

// The filter's status, read again when the screen comes into focus, when flust comes back to the
// foreground, since it changes from the system settings, and on filterStatusChanged. `poll` also
// takes it every two seconds, for the screen that shows it in full: the native side of Android
// answers from memory, without decrypting the settings (modules/flust-filter, FilterConfigStore).
// On iOS that is what the last check found, and a new check says so once it ends.
//
// What the iPhone shows may only be late, such as an access that settles long after a launch, so it
// is read again every five seconds while it shows. The checks of the filter wait for one another. So is
// an Android filter whose resolvers do not answer: each reading has them tried again.
export function useFilterStatus({ poll = false }: { poll?: boolean } = {}) {
  const filter = useAppFilter();
  const { enabling } = filterFailures(useStorage().filter);
  const [status, setStatus] = useState<AppFilterStatus>(() => filter.status());
  // A failure to turn on is over once the filter reads as on, which can come late: it must not show
  // again if the filter stops protecting later.
  const read = useCallback(() => {
    const now = filter.status();
    if (isFilterRunning(filterView(now))) enabling.forget();
    setStatus(now);
  }, [filter, enabling]);
  const refresh = useCallback(() => {
    read();
    filter.check();
  }, [filter, read]);

  // For a button: the status says that the check is under way.
  const checkAgain = useCallback(() => filter.checkAgain(), [filter]);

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

  const late = mayBeLate(status);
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

  return { status, refresh, checkAgain };
}
