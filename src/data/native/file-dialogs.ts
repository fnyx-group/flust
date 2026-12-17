import { requireNativeModule } from 'expo';

import type { FileDialogs, SavedKind, SaveOutcome } from '@/data/native/backup-native-types';

// modules/flust-backup, on Android and iOS.
type FlustBackupDialogs = {
  saveAs(
    name: string,
    file: Uint8Array,
    kind: SavedKind,
  ): Promise<{ saved: boolean; name: string | null }>;
  pickBackup(): Promise<Uint8Array | null>;
};

// Looked up at each call: in a build without the module the call fails, and the screen says so.
function native(): FlustBackupDialogs {
  return requireNativeModule<FlustBackupDialogs>('FlustBackup');
}

export const fileDialogs: FileDialogs = {
  async saveAs(name, file, kind): Promise<SaveOutcome> {
    const outcome = await native().saveAs(name, file, kind);
    return outcome.saved ? { saved: true, name: outcome.name } : { saved: false };
  },
  pickBackup: () => native().pickBackup(),
};
