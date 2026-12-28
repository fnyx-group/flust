import { MIGRATIONS } from '@/data/migrations';
import type { Migration } from '@/data/migrations/migration';
import { openStorage, type OpenStorageError, type Storage } from '@/data/open-storage';
import { resetStorage, type ResetStorageError } from '@/data/reset-storage';
import { commitRestore, prepareRestore, type RestoreError } from '@/data/restore-database';
import { BACKUP_TEMP_NAME, type StorageDeps } from '@/data/storage-deps';
import { cleanUpVideos } from '@/data/video-cleanup';
import { err, ok, type Result } from '@/domain/result';
import { createEraseSteps, type EraseSteps } from '@/lib/erase-steps';

export type StorageService = {
  open(): Promise<Result<Storage, OpenStorageError>>;
  // Takes the open storage, which it closes, or null when it never opened.
  reset(storage: Pick<Storage, 'close'> | null): Promise<Result<void, ResetStorageError>>;
  // Builds the database of a backup's decrypted content, next to the open one, which it leaves as
  // it is.
  prepareRestore(
    storage: Pick<Storage, 'lock'>,
    plain: Uint8Array,
  ): Promise<Result<void, RestoreError>>;
  // Takes the open storage, which it closes, then puts the prepared database where the next open
  // finds it. Fails when storage could not close or the database could not be moved: the data in
  // use is still there then.
  commitRestore(storage: Pick<Storage, 'close'>): Promise<Result<void, 'storage-failed'>>;
};

// Two opens running at once on a first launch would each create a key, and the database could
// end up encrypted with the one that was overwritten. Concurrent calls share the same open.
//
// Resets run one after the other, and an open waits until none is left: a reset that went on after
// an open would delete the new database. `steps` is shared with the erase flow: a step that is late,
// even one that deletes nothing here, such as writing the marker, keeps the database closed until it
// settles.
//
// A reset or a restore asked for once an open has begun waits for that attempt to end: run beside
// it, a reset could delete the key a first launch had just stored, and leave a database no key
// opens. The attempt then closes what it opened, since the reset would delete it or the restore
// replace it, and the open starts again after them.
//
// The videos are cleaned up once per process. Android can mount the app again while it runs, and
// a recording being started then has its row before its file: it must not be marked as missing.
export function createStorageService(
  deps: StorageDeps,
  migrations: readonly Migration[] = MIGRATIONS,
  steps: EraseSteps = createEraseSteps(),
): StorageService {
  let opening: Promise<Result<Storage, OpenStorageError>> | null = null;
  let resets: Promise<unknown> = Promise.resolve();
  // The attempt of the open under way, if any. It never waits for the chain of resets, so a reset
  // can wait for it.
  let attempt: Promise<unknown> = Promise.resolve();
  let cleaned = false;
  // Storages opened and not closed yet. Android can mount the app a second time while the first
  // one is still there, each with its own storage.
  let openCount = 0;

  const cleanUpOnce: typeof cleanUpVideos = async (db, files) => {
    if (cleaned) return;
    cleaned = true;
    await cleanUpVideos(db, files);
  };

  async function openAfterResets(): Promise<Result<Storage, OpenStorageError>> {
    for (;;) {
      let waitedFor: Promise<unknown>;
      do {
        waitedFor = resets;
        await waitedFor;
      } while (waitedFor !== resets);
      if (steps.unfinished()) return err('storage-unavailable');
      const tried = tryOpen(waitedFor);
      attempt = tried;
      const result = await tried;
      if (result !== 'again') return result;
    }
  }

  async function tryOpen(
    waitedFor: Promise<unknown>,
  ): Promise<Result<Storage, OpenStorageError> | 'again'> {
    const opened = await openStorage(deps, migrations, cleanUpOnce);
    if (resets === waitedFor) return opened.ok ? ok(counted(opened.value)) : opened;
    if (opened.ok) {
      try {
        await opened.value.close();
      } catch {
        // The reset or the restore that waits deletes or replaces the files all the same.
      }
    }
    return 'again';
  }

  // Queues `run` in the chain of resets, after the attempt of an open under way.
  function afterOpenAttempt<T>(run: () => Promise<T>): Promise<T> {
    const next = resets.then(async () => {
      await attempt;
      return run();
    });
    resets = next;
    return next;
  }

  function counted(storage: Storage): Storage {
    openCount += 1;
    let closed = false;
    return {
      ...storage,
      async close() {
        await storage.close();
        if (!closed) {
          closed = true;
          openCount -= 1;
        }
      },
    };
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
      return afterOpenAttempt(() => resetStorage(deps, storage, steps));
    },
    // Both run in the chain of resets, so an open waits for them and a reset never deletes a
    // database they are writing.
    prepareRestore(storage, plain) {
      return afterOpenAttempt(() => prepareRestore(deps, storage.lock, plain, migrations));
    },
    // Another storage still open would go on writing to the database the restored one replaces at
    // the next launch: the restore is given up, and the data in use stays.
    commitRestore(storage) {
      return afterOpenAttempt(async (): Promise<Result<void, 'storage-failed'>> => {
        try {
          await storage.close();
          if (openCount > 0) {
            await deps.files.remove(BACKUP_TEMP_NAME);
            return err('storage-failed');
          }
          await commitRestore(deps.files);
          return ok(undefined);
        } catch {
          return err('storage-failed');
        }
      });
    },
  };
}
