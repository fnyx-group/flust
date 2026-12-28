import type { Connection } from '@/data/database';
import type { KeyStore, RandomBytes, StorageKey } from '@/data/storage-key';

// Opening a file that does not exist creates it, keyed with the given key.
export type DatabaseDriver = {
  open(name: string, key: StorageKey): Promise<Connection>;
};

// File operations on databases, by name, in the driver's database directory. `remove` also
// deletes the journal files SQLite keeps next to a database, before the database itself and
// even when it is already gone, and does nothing if none exist.
export type DatabaseFiles = {
  exists(name: string): Promise<boolean>;
  copy(from: string, to: string): Promise<void>;
  move(from: string, to: string): Promise<void>;
  remove(name: string): Promise<void>;
};

// The folder of the video files, each named after its video's id. `list` fails when the folder
// cannot be read, and never takes that for an empty one. `remove` does nothing if the file is gone.
export type VideoFiles = {
  list(): Promise<readonly string[]>;
  remove(name: string): Promise<void>;
};

export type StorageDeps = {
  keyStore: KeyStore;
  randomBytes: RandomBytes;
  driver: DatabaseDriver;
  files: DatabaseFiles;
  // Null where flust has no video journal yet, as on iOS.
  videoFiles: VideoFiles | null;
  // Set by the recorder and the player once they exist. Each must be safe to call again, and when
  // nothing is running.
  stopRecorder?: () => Promise<void>;
  stopPlayer?: () => Promise<void>;
  // Told when a backup left by an interrupted migration could not be read and was deleted.
  onBackupDiscarded?: () => void;
  // Told each time the journey is read without a lapse that its dates rule out.
  onLapseLeftOut?: () => void;
  // Told what SQLCipher runs on, each time a database is opened.
  onCipherLibrary?: (library: string | null) => void;
};

export const DATABASE_NAME = 'flust.db';
export const BACKUP_NAME = 'flust.db.pre-migration';
// The backup is copied here, then renamed: a copy cut short never takes the backup's name.
export const BACKUP_TEMP_NAME = 'flust.db.pre-migration.tmp';
