import type { Database, Executor, Row, SqlValue } from '@/data/database';
import { readUserVersion } from '@/data/migrate';
import { SETTING_KEYS } from '@/data/setting-store';
import { attempt, type StorageError } from '@/data/storage-error';
import { ok, type Result } from '@/domain/result';

// What a backup holds (docs/decisions/0054-encrypted-backup.md). Every table of the schema is in
// one list or the other, and a test fails when a migration adds a table to neither.
export const BACKUP_TABLES = [
  'journey',
  'lapse',
  'lapse_detail',
  'urge_event',
  'check_in',
  'journal_note',
  'unlocked_rank',
  'reason',
  'risk_moment',
  'plan',
] as const;

export const TABLES_LEFT_OUT = [
  // Read through BACKUP_SETTINGS, so that a setting of this phone alone stays on it.
  'setting',
  // A draft of the onboarding, which is over once there is something to back up.
  'onboarding_draft',
  // The video journal is an idea: whether its videos go in a backup is decided with it.
  'video',
] as const;

// The attempts of the lock, a request to stop the filter, whether the iPhone filter should be on, all
// that concerns the apps blocked on an iPhone and a prompt for notifications left without an answer
// belong to this phone.
export const BACKUP_SETTINGS = [
  SETTING_KEYS.language,
  SETTING_KEYS.theme,
  SETTING_KEYS.breathingRhythm,
  SETTING_KEYS.plansAndReasons,
  SETTING_KEYS.announcedSeal,
  SETTING_KEYS.lowMoodDismissedDay,
  SETTING_KEYS.reminders,
  SETTING_KEYS.reminderSuggestion,
  SETTING_KEYS.lock,
  SETTING_KEYS.trustedPerson,
] as const;

export const SNAPSHOT_FORMAT = 1;

// The rows as stored, under the version of the schema that wrote them: a restore creates that
// schema, inserts them, then applies the migrations that came after.
export type BackupSnapshot = {
  readonly format: typeof SNAPSHOT_FORMAT;
  readonly schemaVersion: number;
  readonly createdAt: number;
  readonly tables: Readonly<Record<string, readonly Readonly<Record<string, SqlValue>>[]>>;
  readonly settings: Readonly<Record<string, string>>;
};

export type BackupRepository = {
  // The snapshot as UTF-8 JSON, the bytes the backup encrypts. The caller clears them after use.
  snapshot(now: number): Promise<Result<Uint8Array, StorageError>>;
  // The same snapshot, read the same way, for the readable export (docs/decisions/0055-readable-export.md),
  // which leaves out the settings.
  read(now: number): Promise<Result<BackupSnapshot, StorageError>>;
};

export function createBackupRepository(db: Database): BackupRepository {
  return {
    snapshot: (now) =>
      attempt(async () => {
        // One transaction, so that a note saved meanwhile is either wholly in or wholly out.
        const snapshot = await db.transaction((tx) => readSnapshot(tx, now));
        return ok(new TextEncoder().encode(JSON.stringify(snapshot)));
      }),
    read: (now) => attempt(async () => ok(await db.transaction((tx) => readSnapshot(tx, now)))),
  };
}

async function readSnapshot(tx: Executor, now: number): Promise<BackupSnapshot> {
  const schemaVersion = await readUserVersion(tx);
  if (schemaVersion === null) throw new Error('The schema has no version.');
  const tables: Record<string, Readonly<Record<string, SqlValue>>[]> = {};
  for (const table of BACKUP_TABLES) {
    // In the order the rows were written, so that two backups of the same data are the same.
    const rows = await tx.all(`SELECT * FROM ${table} ORDER BY rowid`);
    tables[table] = rows.map(storedRow);
  }
  const settings: Record<string, string> = {};
  const placeholders = BACKUP_SETTINGS.map(() => '?').join(', ');
  const rows = await tx.all(
    `SELECT key, value FROM setting WHERE key IN (${placeholders}) ORDER BY key`,
    BACKUP_SETTINGS,
  );
  for (const { key, value } of rows) {
    if (typeof key === 'string' && typeof value === 'string') settings[key] = value;
  }
  return { format: SNAPSHOT_FORMAT, schemaVersion, createdAt: now, tables, settings };
}

// The tables hold text, integers, reals and nulls only. Anything else would not survive JSON,
// so the backup fails rather than lose it.
function storedRow(row: Row): Readonly<Record<string, SqlValue>> {
  const stored: Record<string, SqlValue> = {};
  for (const [column, value] of Object.entries(row)) {
    if (value !== null && typeof value !== 'string' && typeof value !== 'number') {
      throw new Error(`Column ${column} holds a value JSON cannot keep.`);
    }
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new Error(`Column ${column} holds a number JSON cannot keep.`);
    }
    stored[column] = value;
  }
  return stored;
}
