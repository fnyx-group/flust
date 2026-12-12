import { Directory, type File } from 'expo-file-system';

import { BACKUP_EXTENSION } from '@/domain/backup';

export type BackupFolder = {
  // Writes the file in one go and returns the name the system gave it, which it numbers when the
  // name is taken, or null when the provider does not show it. A file cut short by a failure is
  // deleted, so the folder never keeps a backup that cannot be opened.
  save(name: string, bytes: Uint8Array): Promise<string | null>;
};

// expo-file-system names the error after its PickerCancelledException. A release build shrinks
// class names, and the code with them, so the message is read too: R8 keeps strings.
const PICKER_CANCELLED_CODE = 'ERR_PICKER_CANCELLED';
const PICKER_CANCELLED_MESSAGE = 'The file picker was cancelled by the user';

// The system's folder picker, so the person chooses where the backup goes: flust keeps no copy of
// its own and shares nothing (docs/decisions/0054-encrypted-backup.md). Null when they close it.
export async function pickBackupFolder(): Promise<BackupFolder | null> {
  let directory: Directory;
  try {
    directory = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (isCancelled(error)) return null;
    throw error;
  }
  return {
    async save(name, bytes) {
      const file = directory.createFile(name, 'application/octet-stream');
      try {
        await file.write(bytes);
      } catch (error) {
        deleteQuietly(file);
        throw error;
      }
      // The name comes from the document's id, which some providers keep opaque.
      return file.name.endsWith(BACKUP_EXTENSION) ? file.name : null;
    },
  };
}

function isCancelled(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = 'code' in error ? error.code : undefined;
  return code === PICKER_CANCELLED_CODE || error.message.includes(PICKER_CANCELLED_MESSAGE);
}

function deleteQuietly(file: File): void {
  try {
    file.delete();
  } catch {
    // The write already failed, and that is what the person is told.
  }
}
