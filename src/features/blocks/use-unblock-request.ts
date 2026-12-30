import type { BlocksRepository } from '@/data/blocks-repository';
import type { AppBlocks } from '@/features/blocks/app-blocks';
import { blocksFailures } from '@/features/blocks/blocks-failures';
import { createUnblockRequests, type UnblockRequests } from '@/features/blocks/unblock-requests';
import { useStoredRequest } from '@/features/filter/use-stored-request';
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

export function useUnblockRequest(blocks: AppBlocks) {
  const requests = unblockRequests(useStorage().blocks, blocks);
  return { requests, ...useStoredRequest(requests) };
}
