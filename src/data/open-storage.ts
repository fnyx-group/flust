import { createBackupRepository, type BackupRepository } from '@/data/backup-repository';
import { createCheckInRepository, type CheckInRepository } from '@/data/check-in-repository';
import { createDatabase, type Database } from '@/data/database';
import { createFilterRepository, type FilterRepository } from '@/data/filter-repository';
import { createJournalRepository, type JournalRepository } from '@/data/journal-repository';
import { createJourneyRepository, type JourneyRepository } from '@/data/journey-repository';
import { createLapseRepository, type LapseRepository } from '@/data/lapse-repository';
import { createLockRepository, type LockRepository } from '@/data/lock-repository';
import { applyMigrations, latestVersion, readUserVersion } from '@/data/migrate';
import { MIGRATIONS } from '@/data/migrations';
import type { Migration } from '@/data/migrations/migration';
import {
  createOnboardingRepository,
  type OnboardingRepository,
} from '@/data/onboarding-repository';
import { createProfileRepository, type ProfileRepository } from '@/data/profile-repository';
import { createRankRepository, type RankRepository } from '@/data/rank-repository';
import { createReminderRepository, type ReminderRepository } from '@/data/reminder-repository';
import { createSettingsRepository, type SettingsRepository } from '@/data/settings-repository';
import {
  createStatisticsRepository,
  type StatisticsRepository,
} from '@/data/statistics-repository';
import {
  BACKUP_NAME,
  BACKUP_TEMP_NAME,
  DATABASE_NAME,
  type DatabaseFiles,
  type StorageDeps,
} from '@/data/storage-deps';
import { createKey, readKey, type StorageKey } from '@/data/storage-key';
import { createUrgeRepository, type UrgeRepository } from '@/data/urge-repository';
import { cleanUpVideos } from '@/data/video-cleanup';
import { createVideoRepository, type VideoRepository } from '@/data/video-repository';
import { validCipherLibrary } from '@/domain/error-log';
import { err, ok, type Result } from '@/domain/result';

export type Storage = {
  readonly journey: JourneyRepository;
  readonly lapses: LapseRepository;
  readonly urges: UrgeRepository;
  readonly checkIns: CheckInRepository;
  readonly journal: JournalRepository;
  readonly videos: VideoRepository;
  readonly profile: ProfileRepository;
  readonly ranks: RankRepository;
  readonly onboarding: OnboardingRepository;
  readonly settings: SettingsRepository;
  readonly reminders: ReminderRepository;
  readonly lock: LockRepository;
  readonly filter: FilterRepository;
  readonly backup: BackupRepository;
  readonly statistics: StatisticsRepository;
  close(): Promise<void>;
};

// 'key-missing' and 'database-unreadable' mean the data can never be read again: only a reset
// helps. Every other error may be temporary and must not lead to a reset.
export type OpenStorageError =
  | 'key-unavailable'
  | 'key-missing'
  | 'database-unreadable'
  | 'cipher-unavailable'
  | 'schema-too-new'
  | 'migration-failed'
  | 'storage-unavailable';

type StorageResult = Result<Storage, OpenStorageError>;
type OpenResult = Result<{ readonly db: Database }, OpenStorageError>;

export async function openStorage(
  deps: StorageDeps,
  migrations: readonly Migration[] = MIGRATIONS,
  cleanUp: typeof cleanUpVideos = cleanUpVideos,
): Promise<StorageResult> {
  try {
    const opened = await open(deps, migrations);
    // Only once the database has opened for good: one that did not says nothing about the videos.
    if (opened.ok) await cleanUp(opened.value.db, deps.videoFiles);
    return opened.ok ? ok(toStorage(deps, opened.value.db)) : opened;
  } catch {
    return err('storage-unavailable');
  }
}

async function open(deps: StorageDeps, migrations: readonly Migration[]): Promise<OpenResult> {
  // A copy cut short is never restored: only a backup that was renamed once complete is.
  await deps.files.remove(BACKUP_TEMP_NAME);

  const key = await readKey(deps.keyStore);
  if (!key.ok) return key;

  const hasDatabase = await deps.files.exists(DATABASE_NAME);
  if (await deps.files.exists(BACKUP_NAME)) {
    // Without the key the backup cannot be checked, and it may be the only copy left.
    if (key.value === null) return err('key-missing');
    const restored = await restoreInterruptedMigration(deps, key.value, migrations, hasDatabase);
    if (!restored.ok) return restored;
    return openWithKey(deps, key.value, migrations);
  }

  if (!hasDatabase) {
    // A key without a database is stale: the iOS keychain outlives an uninstall, and a first
    // launch can stop between storing the key and creating the file. Side files left by a
    // database deleted halfway must not be applied to the new one.
    if (key.value !== null) await deps.keyStore.remove();
    await deps.files.remove(DATABASE_NAME);
    const created = await createKey(deps.keyStore, deps.randomBytes);
    if (!created.ok) return created;
    return openWithKey(deps, created.value, migrations);
  }

  if (key.value === null) return err('key-missing');
  return openWithKey(deps, key.value, migrations);
}

// Writes only happen once storage is open, and the backup is gone by then, so a backup found at
// startup holds the latest data. It replaces the database only once it opens with the key,
// passes quick_check and has a schema version this build knows: a backup damaged by a crash or
// the disk must never replace an intact database. Without a database, as after a restore cut
// short, the backup may be the only copy: a check that fails, perhaps for a passing reason,
// keeps every file and the key for the next launch to try again.
async function restoreInterruptedMigration(
  deps: StorageDeps,
  key: StorageKey,
  migrations: readonly Migration[],
  hasDatabase: boolean,
): Promise<Result<void, OpenStorageError>> {
  const checked = await connect(deps, key, BACKUP_NAME);
  if (checked.ok) {
    await closeQuietly(checked.value.db);
    const { version } = checked.value;
    if (version >= 1 && version <= latestVersion(migrations)) {
      await restoreBackup(deps.files);
      return ok(undefined);
    }
  }
  if (!checked.ok && checked.error === 'cipher-unavailable') return checked;
  if (!hasDatabase) return err('storage-unavailable');
  await deps.files.remove(BACKUP_NAME);
  deps.onBackupDiscarded?.();
  return ok(undefined);
}

// The database and its side files go before the backup takes its name: a journal left behind
// would be applied to the backup as its own. Removing the database also clears side files it
// left when deleted halfway. The last remove clears the side files that opening the backup may
// have left under its name.
async function restoreBackup(files: DatabaseFiles): Promise<void> {
  await files.remove(DATABASE_NAME);
  await files.move(BACKUP_NAME, DATABASE_NAME);
  await files.remove(BACKUP_NAME);
}

async function openWithKey(
  deps: StorageDeps,
  key: StorageKey,
  migrations: readonly Migration[],
): Promise<OpenResult> {
  const opened = await connect(deps, key);
  if (!opened.ok) return opened;
  const { db, version } = opened.value;
  const latest = latestVersion(migrations);

  if (version === latest) return ready(db);
  if (version > latest) {
    await closeQuietly(db);
    return err('schema-too-new');
  }
  if (version === 0) return migrateNew(deps.files, db, migrations);

  await db.close();
  await deps.files.copy(DATABASE_NAME, BACKUP_TEMP_NAME);
  await deps.files.move(BACKUP_TEMP_NAME, BACKUP_NAME);
  return migrateWithBackup(deps, key, migrations, version);
}

type Connected = { db: Database; version: number };

// SQLCipher reads nothing when the key is set: a wrong key or a damaged file only shows when
// pages are read, which quick_check does for the whole file.
async function connect(
  deps: StorageDeps,
  key: StorageKey,
  name: string = DATABASE_NAME,
): Promise<Result<Connected, OpenStorageError>> {
  let db: Database;
  try {
    db = createDatabase(await deps.driver.open(name, key));
  } catch {
    return err('database-unreadable');
  }
  try {
    const cipher = await db.all('PRAGMA cipher_version');
    if (cipher.length === 0) {
      await closeQuietly(db);
      return err('cipher-unavailable');
    }
    deps.onCipherLibrary?.(await readCipherLibrary(db));
    const check = await db.all('PRAGMA quick_check');
    const version = await readUserVersion(db);
    if (check[0]?.quick_check !== 'ok' || version === null) {
      await closeQuietly(db);
      return err('database-unreadable');
    }
    return ok({ db, version });
  } catch {
    await closeQuietly(db);
    return err('database-unreadable');
  }
}

// Only the error report shows it, so failing to read it never keeps the database from opening.
async function readCipherLibrary(db: Database): Promise<string | null> {
  try {
    const rows = await db.all('PRAGMA cipher_provider_version');
    return validCipherLibrary(rows[0]?.cipher_provider_version);
  } catch {
    return null;
  }
}

// A database at version 0 holds no data yet. Removing it on failure lets the next launch start
// fresh instead of offering a reset for an empty file.
async function migrateNew(
  files: DatabaseFiles,
  db: Database,
  migrations: readonly Migration[],
): Promise<OpenResult> {
  try {
    await applyMigrations(db, migrations, 0);
    return await ready(db);
  } catch {
    await closeQuietly(db);
    await files.remove(DATABASE_NAME);
    return err('migration-failed');
  }
}

async function migrateWithBackup(
  deps: StorageDeps,
  key: StorageKey,
  migrations: readonly Migration[],
  from: number,
): Promise<OpenResult> {
  const db = createDatabase(await deps.driver.open(DATABASE_NAME, key));
  try {
    await applyMigrations(db, migrations, from);
  } catch {
    await closeQuietly(db);
    await restoreBackup(deps.files);
    return err('migration-failed');
  }
  try {
    await deps.files.remove(BACKUP_NAME);
  } catch {
    // A backup left behind would be restored on next launch, over any write made after this.
    await closeQuietly(db);
    return err('storage-unavailable');
  }
  return ready(db);
}

// Deleted rows are overwritten with zeros instead of staying in free pages until reused, so a
// deleted note cannot be read back from the file, even by someone holding the key. The setting
// belongs to the connection, so the connection handed to the app sets it. It is set last, so
// that a database refused or rolled back is left exactly as it was found.
async function ready(db: Database): Promise<OpenResult> {
  try {
    await db.exec('PRAGMA secure_delete = ON');
  } catch {
    await closeQuietly(db);
    return err('storage-unavailable');
  }
  return ok({ db });
}

function toStorage(deps: StorageDeps, db: Database): Storage {
  return {
    journey: createJourneyRepository(db),
    lapses: createLapseRepository(db),
    urges: createUrgeRepository(db),
    checkIns: createCheckInRepository(db),
    journal: createJournalRepository(db),
    videos: createVideoRepository(db, deps.randomBytes, deps.videoFiles),
    profile: createProfileRepository(db),
    ranks: createRankRepository(db),
    onboarding: createOnboardingRepository(db),
    settings: createSettingsRepository(db),
    reminders: createReminderRepository(db),
    lock: createLockRepository(db),
    filter: createFilterRepository(db),
    backup: createBackupRepository(db),
    statistics: createStatisticsRepository(db),
    close: () => db.close(),
  };
}

async function closeQuietly(db: Database): Promise<void> {
  await db.close().catch(() => undefined);
}
