import { requireNativeModule } from 'expo';

import type { BackupNative } from '@/data/native/backup-native-types';
import { fileDialogs } from '@/data/native/file-dialogs';

// modules/flust-backup, on Android and iOS. The passphrase goes to the native code, which
// normalizes it, derives the key with Argon2id and clears its bytes: the key never reaches
// JavaScript (docs/decisions/0054-encrypted-backup.md).
type FlustBackupCipher = {
  seal(passphrase: string, plain: Uint8Array): Promise<Uint8Array>;
  open(passphrase: string, file: Uint8Array): Promise<Uint8Array>;
};

// Looked up at each call: in a build without the module the call fails, and the backup says so.
function native(): FlustBackupCipher {
  return requireNativeModule<FlustBackupCipher>('FlustBackup');
}

export const backupNative: BackupNative = {
  ...fileDialogs,
  seal: (passphrase, plain) => native().seal(passphrase, plain),
  open: (passphrase, file) => native().open(passphrase, file),
};
