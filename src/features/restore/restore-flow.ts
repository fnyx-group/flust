import type { RestoreError } from '@/data/restore-database';
import type { Result } from '@/domain/result';

export type PickOutcome =
  | { readonly kind: 'picked'; readonly file: Uint8Array }
  // The person closed the dialog.
  | { readonly kind: 'cancelled' }
  // The lock is on and the phone's own check did not pass: no dialog opened.
  | { readonly kind: 'not-confirmed' }
  // Larger than any backup.
  | { readonly kind: 'not-a-backup' }
  | { readonly kind: 'failed' };

export type PickDeps = {
  confirmOwner(): Promise<boolean>;
  pick(): Promise<Uint8Array | null>;
};

// The phone's own check comes before the dialog, as for a backup: a restore replaces everything.
export async function pickBackupFile(deps: PickDeps): Promise<PickOutcome> {
  if (!(await deps.confirmOwner())) return { kind: 'not-confirmed' };
  try {
    const file = await deps.pick();
    return file === null ? { kind: 'cancelled' } : { kind: 'picked', file };
  } catch (error) {
    return codeOf(error) === 'too-large' ? { kind: 'not-a-backup' } : { kind: 'failed' };
  }
}

export type RestoreOutcome =
  | { readonly kind: 'restored' }
  // A wrong passphrase and a damaged file cannot be told apart.
  | { readonly kind: 'wrong-passphrase' }
  | { readonly kind: 'not-a-backup' }
  // Made by a later flust: an update reads it.
  | { readonly kind: 'too-new' }
  // A first byte that is not a known version: the format has no signature, so this is a file of
  // another kind as often as one a later flust wrote.
  | { readonly kind: 'unknown-file' }
  // Argon2id could not run, such as for want of memory.
  | { readonly kind: 'decryption-failed' }
  // A backup this flust cannot read back.
  | { readonly kind: 'refused' }
  | { readonly kind: 'failed' };

export type RestoreDeps = {
  open(passphrase: string, file: Uint8Array): Promise<Uint8Array>;
  // Builds the database of the content, then puts it in place of the data: StorageGate does it,
  // since storage must close and every screen go first. Nothing changes before it succeeds.
  restore(plain: Uint8Array): Promise<Result<void, RestoreError>>;
};

const OPEN_ERRORS: Readonly<Record<string, RestoreOutcome['kind']>> = {
  'unknown-version': 'unknown-file',
  'not-a-backup': 'not-a-backup',
  'wrong-passphrase-or-damaged': 'wrong-passphrase',
  'derivation-failed': 'decryption-failed',
};

const RESTORE_ERRORS: Readonly<Record<RestoreError, RestoreOutcome['kind']>> = {
  'not-a-backup': 'not-a-backup',
  'too-new': 'too-new',
  refused: 'refused',
  'storage-failed': 'failed',
};

// The whole file is checked before anything is read from it, then the content is checked again
// as data. The decrypted content is cleared once the restore has used it.
export async function restoreFromFile(
  deps: RestoreDeps,
  passphrase: string,
  file: Uint8Array,
): Promise<RestoreOutcome> {
  let plain: Uint8Array;
  try {
    plain = await deps.open(passphrase, file);
  } catch (error) {
    return { kind: OPEN_ERRORS[codeOf(error) ?? ''] ?? 'failed' };
  }
  try {
    const restored = await deps.restore(plain);
    return restored.ok ? { kind: 'restored' } : { kind: RESTORE_ERRORS[restored.error] };
  } catch {
    return { kind: 'failed' };
  } finally {
    plain.fill(0);
  }
}

function codeOf(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null;
  return typeof error.code === 'string' ? error.code : null;
}
