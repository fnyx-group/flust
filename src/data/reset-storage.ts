import type { Storage } from '@/data/open-storage';
import {
  BACKUP_NAME,
  BACKUP_TEMP_NAME,
  DATABASE_NAME,
  type StorageDeps,
} from '@/data/storage-deps';
import { err, ok, type Result } from '@/domain/result';
import { createEraseSteps, succeedsInTime, type EraseSteps } from '@/lib/erase-steps';

export type ResetStorageError = 'reset-failed';

type ResetDeps = Pick<StorageDeps, 'files' | 'keyStore'>;

// Deletes all it can: a step that fails or is late never keeps the next ones from running. It is
// reported at the end, so that the person can try again.
//
// The backup goes before the database, which would otherwise be restored from it on next launch.
// The database key follows: without it, a file that stays can never be read. It goes even when it
// cannot be read, or a damaged file would keep flust from ever starting as new.
//
// `storage` is the open storage, or null when it never opened. A failure to close it is not
// reported: what counts is that the files are gone.
export async function resetStorage(
  deps: ResetDeps,
  storage: Pick<Storage, 'close'> | null,
  steps: EraseSteps = createEraseSteps(),
): Promise<Result<void, ResetStorageError>> {
  await succeedsInTime(() => storage?.close());
  const deleted = [
    await steps.run(() => deps.files.remove(BACKUP_TEMP_NAME)),
    await steps.run(() => deps.files.remove(BACKUP_NAME)),
    await steps.run(() => deps.files.remove(DATABASE_NAME)),
    await steps.run(() => deps.keyStore.remove({ confirmedErase: true })),
  ];
  const gone = deleted.every(Boolean) && !steps.unfinished();
  return gone ? ok(undefined) : err('reset-failed');
}
