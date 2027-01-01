import { BACKUP_TABLES, type BackupSnapshot } from '@/data/backup-repository';
import { createBlocksRepository, type BlocksRepository } from '@/data/blocks-repository';
import { createCheckInRepository } from '@/data/check-in-repository';
import { createDatabase, type Database, type Executor } from '@/data/database';
import { createJournalRepository } from '@/data/journal-repository';
import { createJourneyRepository } from '@/data/journey-repository';
import { createLapseRepository } from '@/data/lapse-repository';
import { createLockRepository, type LockRepository } from '@/data/lock-repository';
import { applyMigrations, latestVersion } from '@/data/migrate';
import type { Migration } from '@/data/migrations/migration';
import { createProfileRepository } from '@/data/profile-repository';
import { createRankRepository } from '@/data/rank-repository';
import { createReminderRepository } from '@/data/reminder-repository';
import { createSettingsRepository } from '@/data/settings-repository';
import { parseSnapshot, type SnapshotError } from '@/data/snapshot-codec';
import { mayPass } from '@/data/sqlite-error';
import { BACKUP_NAME, BACKUP_TEMP_NAME, type StorageDeps } from '@/data/storage-deps';
import { readKey } from '@/data/storage-key';
import { createTrustedPersonRepository } from '@/data/trusted-person-repository';
import { err, ok, type Result } from '@/domain/result';
import { isTimestamp, type Timestamp } from '@/domain/time';

// 'refused' when the content has the shape of a backup but this flust cannot read it back, such
// as a row a column does not allow. 'storage-failed' when the phone could not write the copy.
export type RestoreError = SnapshotError | 'refused' | 'storage-failed';

export type PhoneSettings = {
  readonly lock: Pick<LockRepository, 'loadSettings'>;
  readonly blocks: Pick<BlocksRepository, 'loadVoided'>;
};

// When the backup was made, or null when the file holds a number that is no date.
export type CheckedBackup = { readonly createdAt: Timestamp | null };

type PrepareDeps = Pick<StorageDeps, 'keyStore' | 'driver' | 'files'>;

class Refused extends Error {}

// A full or busy phone fails here as well, and says nothing against the backup.
function refusal(error: unknown): unknown {
  return mayPass(error) ? error : new Refused(String(error));
}

// Builds the restored database next to the one in use, which nothing here touches: under the
// name of a migration's backup cut short, which the next open deletes. It gets the schema of the
// snapshot's version, its rows, the migrations that came after, then must pass quick_check and be
// read back by the repositories the app uses. Any failure deletes it.
//
// `phone` reads what stays from the data in use. A lock that is on stays as it is: a backup could
// otherwise turn it off, or give whoever picks the phone up longer before it asks. The apps that an
// iPhone blocks stay in Apple's store, and so does what flust knows of an access removed since they
// were chosen: it would otherwise say that they are blocked. The restored database holds both
// before it takes its place, so no launch in between opens without them.
export async function prepareRestore(
  deps: PrepareDeps,
  phone: PhoneSettings,
  plain: Uint8Array,
  migrations: readonly Migration[],
): Promise<Result<void, RestoreError>> {
  const snapshot = parseSnapshot(plain, latestVersion(migrations));
  if (!snapshot.ok) return snapshot;
  return buildRestored(deps, phone, snapshot.value, migrations);
}

// Says whether a restore of this backup would go through: it does all that prepareRestore does, then
// deletes what it built, where a restore goes on to commitRestore. A failure to delete it says
// nothing against the backup, and the next open deletes it, as after a crash here.
export async function checkBackup(
  deps: PrepareDeps,
  phone: PhoneSettings,
  plain: Uint8Array,
  migrations: readonly Migration[],
): Promise<Result<CheckedBackup, RestoreError>> {
  const snapshot = parseSnapshot(plain, latestVersion(migrations));
  if (!snapshot.ok) return snapshot;
  const built = await buildRestored(deps, phone, snapshot.value, migrations);
  if (!built.ok) return built;
  await deps.files.remove(BACKUP_TEMP_NAME).catch(() => undefined);
  const { createdAt } = snapshot.value;
  return ok({ createdAt: isTimestamp(createdAt) ? createdAt : null });
}

async function buildRestored(
  deps: PrepareDeps,
  phone: PhoneSettings,
  snapshot: BackupSnapshot,
  migrations: readonly Migration[],
): Promise<Result<void, RestoreError>> {
  const key = await readKey(deps.keyStore);
  if (!key.ok || key.value === null) return err('storage-failed');
  const lock = await phone.lock.loadSettings();
  const voided = await phone.blocks.loadVoided();
  if (!lock.ok || !voided.ok) return err('storage-failed');

  let db: Database | null = null;
  try {
    await deps.files.remove(BACKUP_TEMP_NAME);
    db = createDatabase(await deps.driver.open(BACKUP_TEMP_NAME, key.value));
    const { schemaVersion } = snapshot;
    await applyMigrations(
      db,
      migrations.filter((migration) => migration.version <= schemaVersion),
      0,
    );
    await db.transaction((tx) => insertSnapshot(tx, snapshot));
    await applyMigrations(db, migrations, schemaVersion).catch((error: unknown) => {
      throw refusal(error);
    });
    if (lock.value.enabled) {
      const kept = await createLockRepository(db).saveSettings(lock.value);
      if (!kept.ok) throw new Error('The lock of the phone was not kept.');
    }
    await dropUnreadablePerson(db);
    if (voided.value !== null) {
      const kept = await createBlocksRepository(db).saveVoided(voided.value);
      if (!kept.ok) throw new Error('What is voided on the phone was not kept.');
    }
    await checkReadable(db);
    const toClose = db;
    db = null;
    await toClose.close();
    return ok(undefined);
  } catch (error) {
    if (db !== null) await db.close().catch(() => undefined);
    await deps.files.remove(BACKUP_TEMP_NAME).catch(() => undefined);
    return err(error instanceof Refused ? 'refused' : 'storage-failed');
  }
}

// Gives the prepared database the name of a migration's backup, once storage is closed. The next
// open puts it in place of the database, as after a migration cut short, and a launch that
// follows a crash here does the same. Before this, the data in use stays as it was.
export async function commitRestore(files: StorageDeps['files']): Promise<void> {
  await files.move(BACKUP_TEMP_NAME, BACKUP_NAME);
}

// The number may come from a file that someone else made. One that flust would not take when typed
// is not brought back: the rest of the backup is worth restoring without it.
async function dropUnreadablePerson(db: Database): Promise<void> {
  const repository = createTrustedPersonRepository(db);
  const stored = await repository.load();
  if (!stored.ok || stored.value !== 'unreadable') return;
  const removed = await repository.remove();
  if (!removed.ok) throw new Error('The unreadable person was not removed.');
}

// Column names come from the schema, never from the file, and values are bound: the file only
// chooses which known columns it fills.
async function insertSnapshot(tx: Executor, snapshot: BackupSnapshot): Promise<void> {
  for (const table of BACKUP_TABLES) {
    const rows = snapshot.tables[table];
    if (rows === undefined || rows.length === 0) continue;
    const columns = await columnsOf(tx, table);
    if (columns.size === 0) throw new Refused(`No table ${table} at this version.`);
    for (const row of rows) {
      const names = Object.keys(row);
      if (names.length === 0 || names.some((name) => !columns.has(name))) {
        throw new Refused(`A row of ${table} has an unknown column.`);
      }
      const list = names.map((name) => `"${name}"`).join(', ');
      const marks = names.map(() => '?').join(', ');
      await tx
        .run(
          `INSERT INTO ${table} (${list}) VALUES (${marks})`,
          names.map((name) => row[name] ?? null),
        )
        .catch((error: unknown) => {
          throw refusal(error);
        });
    }
  }
  for (const [key, value] of Object.entries(snapshot.settings)) {
    await tx
      .run('INSERT INTO setting (key, value) VALUES (?, ?)', [key, value])
      .catch((error: unknown) => {
        throw refusal(error);
      });
  }
}

async function columnsOf(tx: Executor, table: string): Promise<ReadonlySet<string>> {
  const rows = await tx.all(`PRAGMA table_info(${table})`);
  return new Set(rows.map((row) => row.name).filter((name) => typeof name === 'string'));
}

// What the app reads at launch and on its screens. A backup without a journey has nothing to
// restore, and one the app cannot read would end on a screen that offers to erase everything.
async function checkReadable(db: Database): Promise<void> {
  const check = await db.all('PRAGMA quick_check');
  if (check[0]?.quick_check !== 'ok') throw new Error('quick_check failed');
  const journey = await createJourneyRepository(db).load();
  if (!journey.ok || journey.value === null) throw new Refused('No journey to restore.');
  const profile = createProfileRepository(db);
  const settings = createSettingsRepository(db);
  const reads = [
    createRankRepository(db).loadUnlocked(),
    createRankRepository(db).loadAnnouncedSeal(),
    createLapseRepository(db).latest(),
    createCheckInRepository(db).since(0),
    createJournalRepository(db).list(),
    profile.load(),
    profile.loadEntries(),
    settings.loadLanguage(),
    settings.loadTheme(),
    settings.loadBreathingRhythm(),
    settings.loadPlansHidden(),
    settings.loadLowMoodDismissedDay(),
    createReminderRepository(db).load(),
    createReminderRepository(db).loadAnswers(),
    createLockRepository(db).loadSettings(),
    createTrustedPersonRepository(db).load(),
  ];
  for (const read of await Promise.all(reads)) {
    if (!read.ok) throw new Refused('A row cannot be read back.');
  }
}
