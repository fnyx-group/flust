import type { Storage } from '@/data/open-storage';
import type { RestoreError } from '@/data/restore-database';
import type { StorageService } from '@/data/storage-service';
import { ok, type Result } from '@/domain/result';

export type RestoreStep = 'restoring' | 'restored' | 'restore-failed';

type RestoreSwapDeps = Pick<StorageService, 'prepareRestore' | 'commitRestore'> & {
  // Planned reminders follow the data: planning stops while storage closes, and the session that
  // opens on the restored data plans them again from its settings.
  pauseReminders: () => Promise<() => void>;
  show: (step: RestoreStep) => void;
};

// The restored database is built while the screens are still there, so a backup refused leaves
// the person where they were, with their data. Only then do the screens go ("restoring"), storage
// close and the database take its place; storage opens again on it ("restored"). When storage
// cannot close or the database cannot move, the data in use is still there ("restore-failed").
export function createRestoreSwap(deps: RestoreSwapDeps) {
  let running = false;
  let closing = false;

  async function restore(
    storage: Pick<Storage, 'blocks' | 'close' | 'lock'>,
    plain: Uint8Array,
  ): Promise<Result<void, RestoreError>> {
    if (running) return { ok: false, error: 'storage-failed' };
    running = true;
    try {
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
    } finally {
      running = false;
    }
  }

  return {
    restore,
    // From the restoring screen until storage is closed and the database moved, a read can still
    // fail on the storage being closed: that is not a failure to show.
    closing: () => closing,
  };
}
