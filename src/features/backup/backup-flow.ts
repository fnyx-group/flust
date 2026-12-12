import type { BackupFolder } from '@/data/native/backup-folder';
import type { Result } from '@/domain/result';
import { canOpenReport } from '@/features/errors/report-access';

export type BackupOutcome =
  // The name is null when the folder's provider does not show it.
  | { readonly kind: 'saved'; readonly fileName: string | null }
  // The person closed the folder picker: nothing was written.
  | { readonly kind: 'cancelled' }
  // The lock is on and the phone's own check did not pass.
  | { readonly kind: 'not-confirmed' }
  // Argon2id or the encryption failed, such as for want of memory: nothing was written.
  | { readonly kind: 'encryption-failed' }
  // The data could not be read, or the file not written: what was written has been deleted.
  | { readonly kind: 'failed' };

export type BackupDeps = {
  confirmOwner(): Promise<boolean>;
  pickFolder(): Promise<BackupFolder | null>;
  snapshot(): Promise<Result<Uint8Array, unknown>>;
  seal(passphrase: string, plain: Uint8Array): Promise<Uint8Array>;
  fileName(): string;
};

// The folder is chosen before the data is read, so a picker closed halfway costs nothing, and the
// data is read last, so the backup holds what was there when it was written. Only the encrypted
// file reaches the folder. The bytes handed to the encryption are cleared once it is done; the
// strings JavaScript made on the way stay until it collects them.
export async function makeBackup(deps: BackupDeps, passphrase: string): Promise<BackupOutcome> {
  if (!(await deps.confirmOwner())) return { kind: 'not-confirmed' };
  let folder: BackupFolder | null;
  try {
    folder = await deps.pickFolder();
  } catch {
    return { kind: 'failed' };
  }
  if (folder === null) return { kind: 'cancelled' };
  const snapshot = await deps.snapshot();
  if (!snapshot.ok) return { kind: 'failed' };
  const plain = snapshot.value;
  let file: Uint8Array;
  try {
    file = await deps.seal(passphrase, plain);
  } catch {
    return { kind: 'encryption-failed' };
  } finally {
    plain.fill(0);
  }
  try {
    return { kind: 'saved', fileName: await folder.save(deps.fileName(), file) };
  } catch {
    return { kind: 'failed' };
  }
}

type ConfirmOwnerDeps = Parameters<typeof canOpenReport>[0] & { lockEnabled: boolean };

// A backup copies everything, so when the app lock is on the phone's own check comes first, with
// the rule of the error report: only a read that confirms there is no screen lock skips it.
export async function confirmOwner(deps: ConfirmOwnerDeps): Promise<boolean> {
  return !deps.lockEnabled || canOpenReport(deps);
}
