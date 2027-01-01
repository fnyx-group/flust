import type { Storage } from '@/data/open-storage';
import type { CheckedBackup, PhoneSettings, RestoreError } from '@/data/restore-database';
import type { StorageService } from '@/data/storage-service';
import { err, ok, type Result } from '@/domain/result';

export type RestoreStep = 'restoring' | 'restored' | 'restore-failed';

type RestoreSwapDeps = Pick<StorageService, 'prepareRestore' | 'commitRestore' | 'checkBackup'> & {
  // Planned reminders follow the data: planning stops while storage closes, and the session that
  // opens on the restored data plans them again from its settings.
  pauseReminders: () => Promise<() => void>;
  show: (step: RestoreStep) => void;
};

// The restored database is built while the screens are still there, so a backup refused leaves
// the person where they were, with their data. Only then do the screens go ("restoring"), storage
// close and the database take its place; storage opens again on it ("restored"). When storage
// cannot close or the database cannot move, the data in use is still there ("restore-failed").
//
// A check builds its database under the same name, then deletes it, and never goes further. One that
// came between the two steps of a restore would delete what the restore is about to put in place, so
// only one of them runs at a time. That is for one mount of the app: with two on Android, commitRestore
// gives the restore up, since the other storage is still open.
export function createRestoreSwap(deps: RestoreSwapDeps) {
  let running = false;
  let closing = false;

  async function alone<T>(
    run: () => Promise<Result<T, RestoreError>>,
  ): Promise<Result<T, RestoreError>> {
    if (running) return err('storage-failed');
    running = true;
    try {
      return await run();
    } finally {
      running = false;
    }
  }

  async function swap(
    storage: PhoneSettings & Pick<Storage, 'close'>,
    plain: Uint8Array,
  ): Promise<Result<void, RestoreError>> {
    const prepared = await deps.prepareRestore(storage, plain);
    if (!prepared.ok) return prepared;
    const resume = await deps.pauseReminders();
    closing = true;
    deps.show('restoring');
    try {
      const committed = await deps.commitRestore(storage);
      closing = false;
      deps.show(committed.ok ? 'restored' : 'restore-failed');
      return committed.ok ? ok(undefined) : committed;
    } finally {
      closing = false;
      resume();
    }
  }

  return {
    restore: (storage: PhoneSettings & Pick<Storage, 'close'>, plain: Uint8Array) =>
      alone(() => swap(storage, plain)),
    check: (
      storage: PhoneSettings,
      plain: Uint8Array,
    ): Promise<Result<CheckedBackup, RestoreError>> =>
      alone(() => deps.checkBackup(storage, plain)),
    // From the restoring screen until storage is closed and the database moved, a read can still
    // fail on the storage being closed: that is not a failure to show.
    closing: () => closing,
  };
}
