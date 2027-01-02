import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { mayBeLate } from '@/domain/filter-state';
import { useAppBlocks } from '@/features/blocks/use-app-blocks';
import type { FilterProgress } from '@/features/filter/app-filter';
import { watchFilterStatus } from '@/features/filter/filter-changes';
import { useAppFilter } from '@/features/filter/use-app-filter';
import { useRefreshWhileShown } from '@/features/filter/use-refresh-while-shown';
import { keptApps, type KeptApps } from '@/features/kept-apps/kept-apps';
import { useStorage } from '@/features/storage/storage-context';

// Null on a phone that has no such setting.
export function useKeptApps(): KeptApps | null {
  return keptApps(useStorage().keptApps);
}

// Watches the setting for as long as flust is open, as for the filter: Apple keeps it, and flust
// reads whether it is still there. The access is the same for all, so what one of them gains counts
// for the others: a turning off that was waiting for it can be finished, and a filter turned off
// without it may be back.
export function useKeptAppsWatch() {
  const kept = useKeptApps();
  const filter = useAppFilter();
  const blocks = useAppBlocks();
  useEffect(() => kept?.setting.start(), [kept]);
  useEffect(() => {
    if (kept === null) return;
    const { setting } = kept;
    const asks = (one: { progress: () => FilterProgress } | null) =>
      one !== null && one.progress() !== 'idle';
    const stops = [
      onceAsked(() => asks(filter) || asks(blocks), setting.check),
      onceAsked(() => asks(setting), filter.check),
    ];
    return () => stops.forEach((stop) => stop());
  }, [kept, filter, blocks]);
}

// Runs `then` each time `asking` is over.
function onceAsked(asking: () => boolean, then: () => void): () => void {
  let asked = asking();
  return watchFilterStatus(() => {
    const ended = asked && !asking();
    asked = asking();
    if (ended) then();
  });
}

// Whether it is asking for the access to Screen Time, for the filter not to ask at the same time.
export function useKeptAppsAsking(): boolean {
  const kept = useKeptApps();
  return useSyncExternalStore(
    watchFilterStatus,
    () => kept !== null && kept.setting.progress() !== 'idle',
  );
}

// The state of the setting, kept up to date while it shows.
export function useKeptAppsView({ setting, enabling }: KeptApps) {
  const [view, setView] = useState(setting.view);
  // A failure to turn on is over once it reads as on, as for the filter (use-filter-status.ts).
  const read = useCallback(() => {
    const now = setting.view();
    if (now.state === 'on') enabling.forget();
    setView(now);
  }, [setting, enabling]);
  const refresh = useCallback(() => {
    read();
    setting.check();
  }, [setting, read]);

  useRefreshWhileShown({ read, refresh, late: mayBeLate({ available: true, screenTime: view }) });

  return { view, refresh };
}
