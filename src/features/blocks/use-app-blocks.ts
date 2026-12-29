import { useCallback, useEffect, useState } from 'react';

import { mayBeLate } from '@/domain/filter-state';
import type { AppBlocks, BlocksStatus } from '@/features/blocks/app-blocks';
import { appBlocks } from '@/features/blocks/blocks-native';
import { useRefreshWhileShown } from '@/features/filter/use-refresh-while-shown';
import { useStorage } from '@/features/storage/storage-context';

// The blocked apps of this iPhone, or null on a phone that has none.
export function useAppBlocks(): AppBlocks | null {
  return appBlocks(useStorage().blocks);
}

// Watches what is blocked for as long as flust is open, as for the filter: Apple keeps it, and flust
// only reads whether it is still there.
export function useBlocksWatch() {
  const blocks = useAppBlocks();
  useEffect(() => blocks?.start(), [blocks]);
}

// What is blocked, kept up to date while it shows, or null where there is no such thing.
export function useBlocksStatus(): { status: BlocksStatus | null; refresh: () => void } {
  const blocks = useAppBlocks();
  const [status, setStatus] = useState(() => blocks?.status() ?? null);
  const read = useCallback(() => setStatus(blocks?.status() ?? null), [blocks]);
  const refresh = useCallback(() => {
    read();
    blocks?.check();
  }, [blocks, read]);
  const view = status?.view ?? null;
  const late =
    view !== null && view.state !== 'voided' && mayBeLate({ available: true, screenTime: view });

  useRefreshWhileShown({ read, refresh, late });

  return { status, refresh };
}
