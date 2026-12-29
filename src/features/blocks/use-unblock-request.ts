import { useState, useSyncExternalStore } from 'react';

import type { BlocksRepository } from '@/data/blocks-repository';
import type { AppBlocks } from '@/features/blocks/app-blocks';
import { blocksFailures } from '@/features/blocks/blocks-failures';
import { createUnblockRequests, type UnblockRequests } from '@/features/blocks/unblock-requests';
import { useStorage } from '@/features/storage/storage-context';

const known = new WeakMap<BlocksRepository, UnblockRequests>();

// One for each database opened, as for the blocked apps (blocks-native.ts).
function unblockRequests(repository: BlocksRepository, blocks: AppBlocks): UnblockRequests {
  const made =
    known.get(repository) ??
    createUnblockRequests({
      repository,
      unblock: blocks.unblock,
      lastFailure: blocksFailures(repository).request,
    });
  known.set(repository, made);
  return made;
}

// The request to unblock, the same on every screen. Only the sheet belongs to one screen: it closes
// with the request it is about, so it never comes back by itself with the next one.
export function useUnblockRequest(blocks: AppBlocks) {
  const requests = unblockRequests(useStorage().blocks, blocks);
  const shown = useSyncExternalStore(requests.subscribe, requests.shown);
  const [sheet, setSheet] = useState<object | null>(null);
  return {
    requests,
    ...shown,
    confirming: sheet !== null && sheet === shown.key && shown.phase?.phase === 'confirm',
    openConfirm: () => setSheet(shown.key),
    closeConfirm: () => setSheet(null),
  };
}
