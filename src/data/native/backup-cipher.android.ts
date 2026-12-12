import { requireNativeModule } from 'expo';

import type { BackupCipher } from '@/data/native/backup-cipher-types';

// modules/flust-backup. The passphrase goes to the native code, which normalizes it, derives the
// key with Argon2id and clears its bytes: the key never reaches JavaScript
// (docs/decisions/0054-encrypted-backup.md).
type FlustBackup = {
  seal(passphrase: string, plain: Uint8Array): Promise<Uint8Array>;
};

// Looked up at each call: in a build without the module the call fails, and the backup says so.
function native(): FlustBackup {
  return requireNativeModule<FlustBackup>('FlustBackup');
}

export const backupCipher: BackupCipher | null = {
  seal: (passphrase, plain) => native().seal(passphrase, plain),
};
