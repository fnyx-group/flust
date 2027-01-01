import type { CheckedBackup, RestoreError } from '@/data/restore-database';
import { err, type Result } from '@/domain/result';
import { codeOf } from '@/data/native/native-error';

export type PickOutcome =
  | { readonly kind: 'picked'; readonly file: Uint8Array }
  // The person closed the dialog.
  | { readonly kind: 'cancelled' }
  // The lock is on and the phone's own check did not pass: no dialog opened.
  | { readonly kind: 'not-confirmed' }
  // flust locked before the dialog could open.
  | { readonly kind: 'locked' }
  // Larger than any backup.
  | { readonly kind: 'not-a-backup' }
  // The phone had not enough memory to read the file, which may be a good backup.
  | { readonly kind: 'out-of-memory' }
  | { readonly kind: 'failed' };

export type PickDeps = {
  confirmOwner(): Promise<boolean>;
  pick(): Promise<Uint8Array | null | 'locked'>;
};

// The phone's own check comes before the dialog, as for a backup: a restore replaces everything, and
// a check says whether a passphrase opens a file.
export async function pickBackupFile(deps: PickDeps): Promise<PickOutcome> {
  if (!(await deps.confirmOwner())) return { kind: 'not-confirmed' };
  try {
    const file = await deps.pick();
    if (file === 'locked') return { kind: 'locked' };
    return file === null ? { kind: 'cancelled' } : { kind: 'picked', file };
  } catch (error) {
    const code = codeOf(error);
    if (code === 'too-large') return { kind: 'not-a-backup' };
    return { kind: code === 'out-of-memory' ? code : 'failed' };
  }
}

// Why a backup was neither restored nor found good.
export type BackupFailure =
  // A wrong passphrase and a damaged file cannot be told apart.
  | 'wrong-passphrase'
  | 'not-a-backup'
  // Made by a later flust, whether its file format or its content: an update reads it.
  | 'too-new'
  // Argon2id could not run, such as for want of memory.
  | 'decryption-failed'
  | 'out-of-memory'
  // A backup this flust cannot read back.
  | 'refused'
  | 'failed';

export type RestoreOutcome = { readonly kind: 'restored' | BackupFailure };

export type CheckOutcome =
  ({ readonly kind: 'checked' } & CheckedBackup) | { readonly kind: BackupFailure };

type OpenDeps = {
  open(passphrase: string, file: Uint8Array): Promise<Uint8Array>;
};

export type RestoreDeps = OpenDeps & {
  // Builds the database of the content, then puts it in place of the data: StorageGate does it,
  // since storage must close and every screen go first. Nothing changes before it succeeds.
  restore(plain: Uint8Array): Promise<Result<void, RestoreError>>;
};

export type CheckDeps = OpenDeps & {
  // Builds the same database, then deletes it. Nothing changes, whatever it finds.
  check(plain: Uint8Array): Promise<Result<CheckedBackup, RestoreError>>;
};

const OPEN_ERRORS: Readonly<Record<string, BackupFailure>> = {
  'unknown-version': 'too-new',
  'not-a-backup': 'not-a-backup',
  'wrong-passphrase-or-damaged': 'wrong-passphrase',
  'derivation-failed': 'decryption-failed',
  'out-of-memory': 'out-of-memory',
};

const RESTORE_ERRORS: Readonly<Record<RestoreError, BackupFailure>> = {
  'not-a-backup': 'not-a-backup',
  'too-new': 'too-new',
  refused: 'refused',
  'storage-failed': 'failed',
};

export async function restoreFromFile(
  deps: RestoreDeps,
  passphrase: string,
  file: Uint8Array,
): Promise<RestoreOutcome> {
  const restored = await withContent(deps, passphrase, file, (plain) => deps.restore(plain));
  return { kind: restored.ok ? 'restored' : restored.error };
}

// Opens the file and checks its content as a restore does, and stops there.
export async function checkFile(
  deps: CheckDeps,
  passphrase: string,
  file: Uint8Array,
): Promise<CheckOutcome> {
  const checked = await withContent(deps, passphrase, file, (plain) => deps.check(plain));
  return checked.ok ? { kind: 'checked', ...checked.value } : { kind: checked.error };
}

// The whole file is checked before anything is read from it, then the content is checked again
// as data. The decrypted content is cleared once `read` has used it.
async function withContent<T>(
  deps: OpenDeps,
  passphrase: string,
  file: Uint8Array,
  read: (plain: Uint8Array) => Promise<Result<T, RestoreError>>,
): Promise<Result<T, BackupFailure>> {
  let plain: Uint8Array;
  try {
    plain = await deps.open(passphrase, file);
  } catch (error) {
    return err(OPEN_ERRORS[codeOf(error) ?? ''] ?? 'failed');
  }
  try {
    const result = await read(plain);
    return result.ok ? result : err(RESTORE_ERRORS[result.error]);
  } catch {
    return err('failed');
  } finally {
    plain.fill(0);
  }
}
