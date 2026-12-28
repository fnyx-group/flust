// A backup can be attacked offline, for as long as anyone wants, so its passphrase has at least 12
// characters (docs/decisions/0054-encrypted-backup.md). Characters are code points after NFC, the
// form the native code derives from, so an accent typed as one key or as two counts once.
export const MIN_PASSPHRASE_LENGTH = 12;

// The largest backup file flust saves, and the largest it opens: one saved above it could never be
// restored. Far above what a journey takes, which is text and numbers only, and small enough for the
// few copies a restore makes in memory on any phone. The native code gets it from here.
export const MAX_BACKUP_BYTES = 16 * 1024 * 1024;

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

// flust-2026-12-12.flustbackup, from the local date, so that the person finds it by its day.
export function backupFileName(now: Date): string {
  return `flust-${localDate(now)}.flustbackup`;
}

// flust-export-2026-12-12.json, the readable export of the same day (docs/decisions/0055-readable-export.md).
export function exportFileName(now: Date): string {
  return `flust-export-${localDate(now)}.json`;
}

function localDate(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}
