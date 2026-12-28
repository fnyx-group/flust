import type { SaveOutcome } from '@/data/native/backup-native-types';
import { saveFailureOf, type SaveFailure } from '@/data/native/native-error';
import { MAX_BACKUP_BYTES } from '@/domain/backup';
import type { Result } from '@/domain/result';
import { canOpenReport } from '@/features/errors/report-access';

export type BackupOutcome =
  // The name is null when the folder's provider does not show it.
  | { readonly kind: 'saved'; readonly fileName: string | null }
  // The person closed the save dialog: nothing was created.
  | { readonly kind: 'cancelled' }
  // The lock is on and the phone's own check did not pass.
  | { readonly kind: 'not-confirmed' }
  // flust locked before the dialog could open: nothing was created.
  | { readonly kind: 'locked' }
  // Argon2id or the encryption failed, such as for want of memory: nothing was created.
  | { readonly kind: 'encryption-failed' }
  // Larger than what flust can restore: no dialog opened, and nothing was created.
  | { readonly kind: 'too-large' }
  // The data could not be read, or the file not written as it should: it has been deleted, or on iOS
  // it may still be in the chosen folder, encrypted, and may not open.
  | { readonly kind: SaveFailure };

export type BackupDeps = {
  confirmOwner(): Promise<boolean>;
  snapshot(): Promise<Result<Uint8Array, unknown>>;
  seal(passphrase: string, plain: Uint8Array): Promise<Uint8Array>;
  saveAs(name: string, file: Uint8Array): Promise<SaveOutcome | 'locked'>;
  fileName(): string;
};

// The file is encrypted before the save dialog opens, so the dialog creates a file only once there
// is something to put in it, and nothing is left behind when reading or encrypting fails. Only the
// encrypted file leaves the app. The bytes handed to the encryption are cleared once it is done;
// the strings JavaScript made on the way stay until it collects them.
export async function makeBackup(deps: BackupDeps, passphrase: string): Promise<BackupOutcome> {
  if (!(await deps.confirmOwner())) return { kind: 'not-confirmed' };
  const snapshot = await deps.snapshot();
  if (!snapshot.ok) return { kind: 'failed' };
  const plain = snapshot.value;
  // The file is never smaller than its content: the derivation is spared, which could fail for want
  // of memory and hide the reason.
  if (plain.length > MAX_BACKUP_BYTES) {
    plain.fill(0);
    return { kind: 'too-large' };
  }
  let file: Uint8Array;
  try {
    file = await deps.seal(passphrase, plain);
  } catch {
    return { kind: 'encryption-failed' };
  } finally {
    plain.fill(0);
  }
  if (file.length > MAX_BACKUP_BYTES) return { kind: 'too-large' };
  let saved: SaveOutcome | 'locked';
  try {
    saved = await deps.saveAs(deps.fileName(), file);
  } catch (error) {
    return { kind: saveFailureOf(error) };
  }
  if (saved === 'locked') return { kind: 'locked' };
  return saved.saved ? { kind: 'saved', fileName: saved.name } : { kind: 'cancelled' };
}

type ConfirmOwnerDeps = Parameters<typeof canOpenReport>[0] & { lockEnabled: boolean };

// A backup copies everything, so when the app lock is on the phone's own check comes first, with
// the rule of the error report: only a read that confirms there is no screen lock skips it.
export async function confirmOwner(deps: ConfirmOwnerDeps): Promise<boolean> {
  return !deps.lockEnabled || canOpenReport(deps);
}
