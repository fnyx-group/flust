import { requireNativeModule } from 'expo';

import type { BackupNative, SavedKind, SaveOutcome } from '@/data/native/backup-native-types';

// modules/flust-backup. The passphrase goes to the native code, which normalizes it, derives the
// key with Argon2id and clears its bytes: the key never reaches JavaScript
// (docs/decisions/0054-encrypted-backup.md).
type FlustBackup = {
  seal(passphrase: string, plain: Uint8Array): Promise<Uint8Array>;
  saveAs(
    name: string,
    file: Uint8Array,
    kind: SavedKind,
  ): Promise<{ saved: boolean; name: string | null }>;
  pickBackup(): Promise<Uint8Array | null>;
  open(passphrase: string, file: Uint8Array): Promise<Uint8Array>;
};

// Looked up at each call: in a build without the module the call fails, and the backup says so.
function native(): FlustBackup {
  return requireNativeModule<FlustBackup>('FlustBackup');
}

export const backupNative: BackupNative | null = {
  seal: (passphrase, plain) => native().seal(passphrase, plain),
  async saveAs(name, file, kind): Promise<SaveOutcome> {
    const outcome = await native().saveAs(name, file, kind);
    return outcome.saved ? { saved: true, name: outcome.name } : { saved: false };
  },
  pickBackup: () => native().pickBackup(),
  open: (passphrase, file) => native().open(passphrase, file),
};
