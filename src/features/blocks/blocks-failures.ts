import type { BlocksRepository } from '@/data/blocks-repository';
import type { ChooseProblem } from '@/features/blocks/app-blocks';
import { createLastFailure, type LastFailure } from '@/features/filter/filter-failures';

// Why a request to unblock did not go through. 'kept': it all stays blocked. 'unconfirmed': flust
// cannot tell. 'changed': Apple's store no longer holds these values, so nothing was unblocked, and
// this request can never go through.
export type UnblockFailure = 'saveFailed' | 'kept' | 'unconfirmed' | 'changed';

type BlocksFailures = {
  // Choosing what is blocked, or checking the access.
  readonly choosing: LastFailure<ChooseProblem>;
  readonly request: LastFailure<UnblockFailure>;
};

const failures = new WeakMap<BlocksRepository, BlocksFailures>();

// Apart from those of the filter, and held for the same reasons (features/filter/filter-failures.ts).
export function blocksFailures(repository: BlocksRepository): BlocksFailures {
  const known = failures.get(repository);
  if (known !== undefined) return known;
  const created: BlocksFailures = { choosing: createLastFailure(), request: createLastFailure() };
  failures.set(repository, created);
  return created;
}
