import type { RequestRepository } from '@/data/screen-time-settings';
import {
  common,
  covers,
  EVERYTHING,
  isNothing,
  isSameRemoval,
  requestBeforeAdding,
  type BlockedItems,
  type UnblockRequest,
} from '@/domain/app-blocks';
import type { AppBlocks } from '@/features/blocks/app-blocks';
import type { UnblockFailure } from '@/features/blocks/blocks-failures';
import type { LastFailure } from '@/features/filter/filter-failures';
import { createStoredRequest } from '@/features/filter/stored-request';

type UnblockRequestsDeps = {
  readonly repository: RequestRepository<UnblockRequest>;
  readonly unblock: AppBlocks['unblock'];
  readonly lastFailure: LastFailure<UnblockFailure>;
};

export type UnblockRequests = ReturnType<typeof createUnblockRequests>;

// The one request to unblock, by the rules of the filter's (features/filter/stored-request.ts), and
// what those of the blocked apps add to them (docs/decisions/0071-block-apps-on-iphone.md).
export function createUnblockRequests({ repository, unblock, lastFailure }: UnblockRequestsDeps) {
  const stored = createStoredRequest<UnblockRequest, UnblockFailure>({
    repository,
    lastFailure,
    isSame: (request, other) => isSameRemoval(request.removal, other.removal),
    async apply(confirmed) {
      const outcome = await unblock(async () => (await confirmed())?.removal ?? null);
      if (outcome === 'off') return null;
      return outcome === 'unknown' ? 'unconfirmed' : outcome;
    },
    ends: (failure) => failure === 'changed',
  });
  return {
    ...stored,
    // Before `added` is blocked: a request that would take it out starts its wait again. False when
    // nothing may be added.
    beforeAdding: (added: BlockedItems) =>
      stored.replaceFirst((current) => requestBeforeAdding(current, added)),
    // What is blocked was read. A request for values that Apple's store no longer has can never go
    // through. It says so, unless they went with its own confirmation, whose answer was only late.
    compare(held: BlockedItems) {
      const { request, busy } = stored.shown();
      if (request === null || busy) return;
      const { removal } = request;
      if (removal === EVERYTHING || covers(held, removal)) return;
      if (stored.tried() && isNothing(common(held, removal))) stored.cancel();
      else stored.giveUp('changed');
    },
  };
}
