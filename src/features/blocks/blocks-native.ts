import type { BlocksRepository } from '@/data/blocks-repository';
import { screenTimeBridge } from '@/data/native/screen-time-filter';
import { createAppBlocks, type AppBlocks } from '@/features/blocks/app-blocks';
import { filterStatusChanged } from '@/features/filter/filter-changes';

const known = new WeakMap<BlocksRepository, AppBlocks>();

// The blocked apps of this iPhone, or null elsewhere: nothing of them shows on Android. One for each
// database opened, as for the filter (features/filter/filter-native.ts).
export function appBlocks(repository: BlocksRepository): AppBlocks | null {
  const bridge = screenTimeBridge();
  if (bridge === null) return null;
  const made =
    known.get(repository) ??
    createAppBlocks({
      bridge,
      repository,
      onChange: filterStatusChanged,
      onProgress: filterStatusChanged,
    });
  known.set(repository, made);
  return made;
}
