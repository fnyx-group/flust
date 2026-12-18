import type { SaveOutcome } from '@/data/native/backup-native-types';
import { codeOf } from '@/data/native/native-error';
import type { Result } from '@/domain/result';
import { canOpenReport } from '@/features/errors/report-access';

export type BackupOutcome =
  // The name is null when the folder's provider does not show it.
  | { readonly kind: 'saved'; readonly fileName: string | null }
  // The person closed the save dialog: nothing was created.
  | { readonly kind: 'cancelled' }
  // The lock is on and the phone's own check did not pass.
  | { readonly kind: 'not-confirmed' }
  // Argon2id or the encryption failed, such as for want of memory: nothing was created.
  | { readonly kind: 'encryption-failed' }
  // The data could not be read, or the file not written as it should: it has been deleted.
  | { readonly kind: 'failed' }
  // The saved file could not be read back as written, on iOS: it may still be in the chosen folder,
  // encrypted, and may not open.
  | { readonly kind: 'left-unchecked' };

export type BackupDeps = {
  confirmOwner(): Promise<boolean>;
  snapshot(): Promise<Result<Uint8Array, unknown>>;
  seal(passphrase: string, plain: Uint8Array): Promise<Uint8Array>;
  saveAs(name: string, file: Uint8Array): Promise<SaveOutcome>;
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
  let file: Uint8Array;
  try {
    file = await deps.seal(passphrase, plain);
  } catch {
    return { kind: 'encryption-failed' };
  } finally {
    plain.fill(0);
  }
  let saved: SaveOutcome;
  try {
    saved = await deps.saveAs(deps.fileName(), file);
  } catch (error) {
    return codeOf(error) === 'left-unchecked' ? { kind: 'left-unchecked' } : { kind: 'failed' };
  }
  return saved.saved ? { kind: 'saved', fileName: saved.name } : { kind: 'cancelled' };
}

type ConfirmOwnerDeps = Parameters<typeof canOpenReport>[0] & { lockEnabled: boolean };

// A backup copies everything, so when the app lock is on the phone's own check comes first, with
// the rule of the error report: only a read that confirms there is no screen lock skips it.
export async function confirmOwner(deps: ConfirmOwnerDeps): Promise<boolean> {
  return !deps.lockEnabled || canOpenReport(deps);
}
