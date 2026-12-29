import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';

import type { FileDialogs, SavedKind, SaveOutcome } from '@/data/native/backup-native-types';
import { MAX_BACKUP_BYTES } from '@/domain/backup';

type NativeOutcome = { saved: boolean; name: string | null };

// modules/flust-backup, on Android and iOS.
type FlustBackupDialogs = {
  saveAs(name: string, file: Uint8Array, kind: SavedKind): Promise<NativeOutcome>;
  // Android only, the three of them.
  chooseExport(name: string): Promise<boolean>;
  writeExport(file: Uint8Array): Promise<NativeOutcome>;
  discardExport(): Promise<boolean>;
  pickBackup(maxBytes: number): Promise<Uint8Array | null>;
  // iOS only.
  closeDialog(): Promise<void>;
};

// Looked up at each call: in a build without the module the call fails, and the screen says so.
function native(): FlustBackupDialogs {
  return requireNativeModule<FlustBackupDialogs>('FlustBackup');
}

function outcomeOf({ saved, name }: NativeOutcome): SaveOutcome {
  return saved ? { saved, name } : { saved };
}

export const fileDialogs: FileDialogs = {
  saveAs: async (name, file, kind) => outcomeOf(await native().saveAs(name, file, kind)),
  chooseExport: (name) => native().chooseExport(name),
  writeExport: async (file) => outcomeOf(await native().writeExport(file)),
  discardExport: () => native().discardExport(),
  pickBackup: () => native().pickBackup(MAX_BACKUP_BYTES),
};

// Closes the dialog that is open, if any, on iOS, where it shows inside flust, over the lock screen.
// On Android flust is in the background while the dialog shows, and cannot tell a person choosing a
// folder from a phone left behind, so it leaves the dialog open. Never rejects, since the lock does
// not wait for it.
export async function closeFileDialog(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await native().closeDialog();
  } catch {
    // A build without the module has no dialog to close.
  }
}
