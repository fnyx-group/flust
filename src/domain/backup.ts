// A backup can be attacked offline, for as long as anyone wants, so its passphrase has at least 12
// characters (docs/decisions/0054-encrypted-backup.md). Characters are code points after NFC, the
// form the native code derives from, so an accent typed as one key or as two counts once.
export const MIN_PASSPHRASE_LENGTH = 12;

export type PassphraseCheck = 'too-short' | 'different' | 'ok';

export function passphraseLength(passphrase: string): number {
  return [...passphrase.normalize('NFC')].length;
}

// The confirmation must match once both are normalized, since two keyboards can type the same
// text in different forms.
export function checkPassphrase(passphrase: string, confirmation: string): PassphraseCheck {
  if (passphraseLength(passphrase) < MIN_PASSPHRASE_LENGTH) return 'too-short';
  if (passphrase.normalize('NFC') !== confirmation.normalize('NFC')) return 'different';
  return 'ok';
}

export const BACKUP_EXTENSION = '.flustbackup';

// flust-2026-12-12.flustbackup, from the local date, so that the person finds it by its day.
export function backupFileName(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `flust-${now.getFullYear()}-${month}-${day}${BACKUP_EXTENSION}`;
}
