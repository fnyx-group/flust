import { getRandomBytesAsync } from 'expo-crypto';

import { errorLog } from '@/data/native/expo-diagnostics';
import { expoDriver } from '@/data/native/expo-driver';
import { expoFiles } from '@/data/native/expo-files';
import { expoKeyStore } from '@/data/native/expo-key-store';
import { videoFiles } from '@/data/native/video-files';
import { createStorageService } from '@/data/storage-service';
import { toEntry } from '@/domain/error-log';

let openedCipherLibrary: string | null = null;

// Null until a database has opened.
export function cipherLibrary(): string | null {
  return openedCipherLibrary;
}

export const storageService = createStorageService({
  keyStore: expoKeyStore,
  randomBytes: getRandomBytesAsync,
  driver: expoDriver,
  files: expoFiles,
  videoFiles,
  // The kind alone: nothing about the file or its content is recorded.
  onBackupDiscarded: () => {
    void errorLog.record(toEntry({ at: Date.now(), kind: 'backup-discarded' }));
  },
  onCipherLibrary: (library) => {
    openedCipherLibrary = library;
  },
});

export { eraseMarker } from '@/data/native/erase-marker';
export { errorLog, launchGuard } from '@/data/native/expo-diagnostics';
