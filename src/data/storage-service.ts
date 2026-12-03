import type { Migration } from '@/data/migrations/migration';
import { openStorage, type OpenStorageError, type Storage } from '@/data/open-storage';
import { resetStorage, type ResetStorageError } from '@/data/reset-storage';
import type { StorageDeps } from '@/data/storage-deps';
import { cleanUpVideos } from '@/data/video-cleanup';
import { err, type Result } from '@/domain/result';
import { createEraseSteps } from '@/lib/erase-steps';

export type StorageService = {
  open(): Promise<Result<Storage, OpenStorageError>>;
  // Takes the open storage, which it closes, or null when it never opened.
  reset(storage: Pick<Storage, 'close'> | null): Promise<Result<void, ResetStorageError>>;
};

// Two opens running at once on a first launch would each create a key, and the database could
// end up encrypted with the one that was overwritten. Concurrent calls share the same open.
//
// Resets run one after the other, and an open waits for them: a reset that went on after an open
// would delete the new database. A deletion that is late keeps everything closed until it settles.
//
// The videos are cleaned up once per process. Android can mount the app again while it runs, and
// a recording being started then has its row before its file: it must not be marked as missing.
export function createStorageService(
  deps: StorageDeps,
  migrations?: readonly Migration[],
): StorageService {
  let opening: Promise<Result<Storage, OpenStorageError>> | null = null;
  let resets: Promise<unknown> = Promise.resolve();
  let cleaned = false;
  const steps = createEraseSteps();

  const cleanUpOnce: typeof cleanUpVideos = async (db, files) => {
    if (cleaned) return;
    cleaned = true;
    await cleanUpVideos(db, files);
  };

  async function openAfterResets(): Promise<Result<Storage, OpenStorageError>> {
    await resets;
    if (steps.unfinished()) return err('storage-unavailable');
    return openStorage(deps, migrations, cleanUpOnce);
  }

  return {
    open() {
      opening ??= openAfterResets().finally(() => {
        opening = null;
      });
      return opening;
    },
    reset(storage) {
      // resetStorage turns every failure into a Result, so the chain never rejects.
      const reset = resets.then(() => resetStorage(deps, storage, steps));
      resets = reset;
      return reset;
    },
  };
}
