import { useState, useSyncExternalStore } from 'react';

import type { Waiting } from '@/domain/filter-request';
import type { StoredRequest } from '@/features/filter/stored-request';

// A request that waits, the same on every screen. Only the sheet belongs to one screen: it closes
// with the request it is about, so one left open never comes back by itself with the next request.
export function useStoredRequest<T extends Waiting>({
  subscribe,
  shown,
}: Pick<StoredRequest<T, never>, 'subscribe' | 'shown'>) {
  const current = useSyncExternalStore(subscribe, shown);
  const [sheet, setSheet] = useState<object | null>(null);
  return {
    ...current,
    confirming: sheet !== null && sheet === current.key && current.phase?.phase === 'confirm',
    openConfirm: () => setSheet(current.key),
    closeConfirm: () => setSheet(null),
  };
}
