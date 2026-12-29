import type { Database } from '@/data/database';
import type { RequestCodec } from '@/data/saved-request-codec';
import { readSetting, writeSetting } from '@/data/setting-store';
import { attempt, type StorageError } from '@/data/storage-error';
import { resumeRequest, type ClockReading, type Waiting } from '@/domain/filter-request';
import { ok, type Result } from '@/domain/result';
import type { SavedChoice } from '@/domain/screen-time';

const ON = 'on';
const OFF = 'off';

export type RequestRepository<T extends Waiting> = {
  // The request as it stands now, with the time since it was saved taken off. The clock is read
  // after the stored value: a save landing in between would put the saved clock ahead, which reads
  // as a reboot where there is no boot count. Null too when the clock cannot be read.
  loadRequest(readClock: () => ClockReading | null): Promise<Result<T | null, StorageError>>;
  saveRequest(request: T, now: ClockReading): Promise<Result<void, StorageError>>;
  clearRequest(): Promise<Result<void, StorageError>>;
};

export type WantedRepository = {
  // Null when nothing is stored, as in a new journey or after a restore.
  loadWanted(): Promise<Result<SavedChoice, StorageError>>;
  saveWanted(wanted: boolean): Promise<Result<void, StorageError>>;
  // Back to no choice.
  clearWanted(): Promise<Result<void, StorageError>>;
};

export function createRequestRepository<T extends Waiting>(
  db: Database,
  key: string,
  codec: RequestCodec<T>,
): RequestRepository<T> {
  return {
    loadRequest: (readClock) =>
      attempt(async () => {
        const saved = codec.decode(await readSetting(db, key));
        const now = readClock();
        return ok(saved === null || now === null ? null : resumeRequest(saved, now));
      }),
    saveRequest: (request, now) => saveValue(db, key, codec.encode({ request, at: now })),
    clearRequest: () => clearValue(db, key),
  };
}

export function createWantedRepository(db: Database, key: string): WantedRepository {
  return {
    loadWanted: () =>
      attempt(async () => {
        const value = await readSetting(db, key);
        return ok(value === ON || value === OFF ? value : null);
      }),
    saveWanted: (wanted) => saveValue(db, key, wanted ? ON : OFF),
    clearWanted: () => clearValue(db, key),
  };
}

export function saveValue(db: Database, key: string, value: string) {
  return attempt(async () => {
    await db.transaction((tx) => writeSetting(tx, key, value));
    return ok(undefined);
  });
}

export function clearValue(db: Database, key: string) {
  return attempt(async () => {
    await db.transaction((tx) => tx.run('DELETE FROM setting WHERE key = ?', [key]));
    return ok(undefined);
  });
}
