import { getRandomBytesAsync } from 'expo-crypto';

import { MIGRATIONS } from '@/data/migrations';
import { errorLog } from '@/data/native/expo-diagnostics';
import { expoDriver } from '@/data/native/expo-driver';
import { expoFiles } from '@/data/native/expo-files';
import { expoKeyStore } from '@/data/native/expo-key-store';
import { videoFiles } from '@/data/native/video-files';
import { createStorageService } from '@/data/storage-service';
import { toEntry } from '@/domain/error-log';
import { createEraseSteps } from '@/lib/erase-steps';

let openedCipherLibrary: string | null = null;

// Null until a database has opened.
export function cipherLibrary(): string | null {
  return openedCipherLibrary;
}

// One for the whole process: the erase flow and the storage service share it, so that the database
// never opens while a step of an erase is still running.
export const eraseSteps = createEraseSteps();

export const storageService = createStorageService(
  {
    keyStore: expoKeyStore,
    randomBytes: getRandomBytesAsync,
    driver: expoDriver,
    files: expoFiles,
    videoFiles,
    // The kind alone: nothing about the file or its content is recorded.
    onBackupDiscarded: () => {
      void errorLog.record(toEntry({ at: Date.now(), kind: 'backup-discarded' }));
    },
    // The kind alone here too: neither the date of the lapse nor that of the start.
    onLapseLeftOut: () => {
      void errorLog.recordOnce(toEntry({ at: Date.now(), kind: 'lapse-left-out' }));
    },
    onCipherLibrary: (library) => {
      openedCipherLibrary = library;
    },
  },
  MIGRATIONS,
  eraseSteps,
);

export { eraseMarker } from '@/data/native/erase-marker';
export { errorLog, launchGuard } from '@/data/native/expo-diagnostics';
export { eraseFilter } from '@/data/native/screen-time-filter';
