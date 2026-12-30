import { useCallback, useState } from 'react';

import {
  filterView,
  isFilterRunning,
  mayBeLate,
  type AppFilterStatus,
} from '@/domain/filter-state';
import { filterFailures } from '@/features/filter/filter-failures';
import { useAppFilter } from '@/features/filter/use-app-filter';
import { useRefreshWhileShown } from '@/features/filter/use-refresh-while-shown';
import { useStorage } from '@/features/storage/storage-context';

// The filter's status, kept up to date while it shows. `poll` is for the screen that shows it in
// full: the native side of Android answers from memory, without decrypting the settings
// (modules/flust-filter, FilterConfigStore). On iOS that is what the last check found, and a new
// check says so once it ends.
//
// What the iPhone shows may only be late, such as an access that settles long after a launch, so it
// is read again while it shows. The checks of the filter wait for one another. So is an Android
// filter whose resolvers do not answer: each reading has them tried again.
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

  useRefreshWhileShown({ read, refresh, late: mayBeLate(status), poll });

  return { status, refresh, checkAgain };
}
