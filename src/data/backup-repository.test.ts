import { BACKUP_SETTINGS, BACKUP_TABLES, TABLES_LEFT_OUT } from '@/data/backup-repository';
import { latestVersion } from '@/data/migrate';
import { MIGRATIONS } from '@/data/migrations';
import { openStorage } from '@/data/open-storage';
import { SETTING_KEYS } from '@/data/setting-store';
import { DATABASE_NAME } from '@/data/storage-deps';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';

const NOW = Date.UTC(2026, 11, 12, 18, 0);

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  return { ...fake, storage };
}

async function snapshotOf(storage: Awaited<ReturnType<typeof setUp>>['storage']) {
  const bytes = unwrap(await storage.backup.snapshot(NOW));
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

describe('backup repository', () => {
  it('puts every table of the schema either in a backup or out of it, never both', async () => {
    const { disk } = await setUp();

    const tables = disk
      .query(
        DATABASE_NAME,
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
      )
      .map((row) => row.name);

    expect([...BACKUP_TABLES, ...TABLES_LEFT_OUT].sort()).toEqual([...tables].sort());
    expect(BACKUP_TABLES.filter((table) => TABLES_LEFT_OUT.includes(table as never))).toEqual([]);
  });

  it('reads for the export the same snapshot a backup encrypts', async () => {
    const fake = await setUp();
    await seedJourney(fake, journeyOf(Date.UTC(2026, 10, 1), [Date.UTC(2026, 10, 20)]));

    const read = unwrap(await fake.storage.backup.read(NOW));

    expect(read).toEqual(await snapshotOf(fake.storage));
  });

  it('keeps the settings of this phone alone out of a backup', () => {
    expect(BACKUP_SETTINGS).not.toContain(SETTING_KEYS.lockAttempts);
    expect(BACKUP_SETTINGS).not.toContain(SETTING_KEYS.filterRequest);
    expect(BACKUP_SETTINGS).not.toContain(SETTING_KEYS.filterWanted);
    expect(BACKUP_SETTINGS).not.toContain(SETTING_KEYS.blocksRequest);
    expect(BACKUP_SETTINGS).not.toContain(SETTING_KEYS.blocksWanted);
    expect(BACKUP_SETTINGS).not.toContain(SETTING_KEYS.blocksVoided);
    expect(BACKUP_SETTINGS).not.toContain(SETTING_KEYS.keptAppsRequest);
    expect(BACKUP_SETTINGS).not.toContain(SETTING_KEYS.keptAppsWanted);
    expect(BACKUP_SETTINGS).not.toContain(SETTING_KEYS.reminderPrompt);
    expect(
      [
        ...BACKUP_SETTINGS,
        SETTING_KEYS.lockAttempts,
        SETTING_KEYS.filterRequest,
        SETTING_KEYS.filterWanted,
        SETTING_KEYS.blocksRequest,
        SETTING_KEYS.blocksWanted,
        SETTING_KEYS.blocksVoided,
        SETTING_KEYS.keptAppsRequest,
        SETTING_KEYS.keptAppsWanted,
        SETTING_KEYS.reminderPrompt,
      ].sort(),
    ).toEqual(Object.values(SETTING_KEYS).sort());
  });

  it('holds the rows as stored, under the version of the schema', async () => {
    const fake = await setUp();
    await seedJourney(fake, journeyOf(Date.UTC(2026, 10, 1)));
    const raw = await fake.rawDatabase();
    await raw.run('INSERT INTO lapse (id, at) VALUES (4, ?)', [Date.UTC(2026, 10, 20)]);
    await raw.run(
      `INSERT INTO journal_note (id, local_day, created_at, utc_offset, updated_at, title, body)
       VALUES (2, 20420, ?, 60, ?, NULL, 'Une note')`,
      [Date.UTC(2026, 10, 21), Date.UTC(2026, 10, 22)],
    );
    await raw.run("INSERT INTO unlocked_rank (rank_id) VALUES ('first-step')");
    await raw.close();

    const snapshot = await snapshotOf(fake.storage);

    expect(snapshot).toMatchObject({
      format: 1,
      schemaVersion: latestVersion(MIGRATIONS),
      createdAt: NOW,
    });
    const tables = snapshot.tables as Record<string, unknown[]>;
    expect(Object.keys(tables)).toEqual([...BACKUP_TABLES]);
    expect(tables.journey).toEqual([{ id: 1, start_at: Date.UTC(2026, 10, 1) }]);
    expect(tables.lapse).toEqual([{ id: 4, at: Date.UTC(2026, 10, 20), recorded_at: null }]);
    expect(tables.journal_note).toEqual([
      {
        id: 2,
        local_day: 20420,
        created_at: Date.UTC(2026, 10, 21),
        utc_offset: 60,
        updated_at: Date.UTC(2026, 10, 22),
        title: null,
        body: 'Une note',
      },
    ]);
    expect(tables.unlocked_rank).toEqual([{ rank_id: 'first-step' }]);
    expect(tables.check_in).toEqual([]);
  });

  it('keeps the chosen settings and leaves out the lock attempts and the state of the filter', async () => {
    const fake = await setUp();
    unwrap(await fake.storage.settings.saveLanguage('fr'));
    unwrap(await fake.storage.settings.saveTheme('dark'));
    unwrap(await fake.storage.settings.saveBreathingRhythm('square'));
    unwrap(await fake.storage.settings.savePlansHidden(true));
    unwrap(await fake.storage.lock.saveSettings({ enabled: true, delay: 0 }));
    unwrap(await fake.storage.filter.saveWanted(true));
    const raw = await fake.rawDatabase();
    await raw.run("INSERT INTO setting (key, value) VALUES ('lock-attempts', '{}')");
    await raw.run("INSERT INTO setting (key, value) VALUES ('filter-request', '{}')");
    await raw.run("INSERT INTO setting (key, value) VALUES ('unknown', 'x')");
    await raw.close();

    const snapshot = await snapshotOf(fake.storage);

    expect(snapshot.settings).toEqual({
      language: 'fr',
      theme: 'dark',
      'breathing-rhythm': 'square',
      'plans-and-reasons': 'hidden',
      lock: JSON.stringify({ enabled: true, delay: 0 }),
    });
  });

  it('leaves out a draft of the onboarding', async () => {
    const fake = await setUp();
    const raw = await fake.rawDatabase();
    const columns = await raw.all('PRAGMA table_info(onboarding_draft)');
    await raw.close();

    const snapshot = await snapshotOf(fake.storage);

    expect(columns.length).toBeGreaterThan(0);
    expect(Object.keys(snapshot.tables as object)).not.toContain('onboarding_draft');
    expect(Object.keys(snapshot.tables as object)).not.toContain('video');
    expect(Object.keys(snapshot.tables as object)).not.toContain('setting');
  });

  it('refuses a value JSON cannot keep rather than change it', async () => {
    const fake = await setUp();
    const raw = await fake.rawDatabase();
    await raw.run('ALTER TABLE reason ADD COLUMN picture BLOB');
    await raw.run(
      "INSERT INTO reason (id, position, custom_text, picture) VALUES (9, 0, 'Moi', X'00')",
    );
    await raw.close();

    expect(await fake.storage.backup.snapshot(NOW)).toEqual({
      ok: false,
      error: 'storage-failed',
    });
  });

  it('reports a database that fails as a storage error', async () => {
    const fake = await setUp();
    await fake.storage.close();

    expect(await fake.storage.backup.snapshot(NOW)).toEqual({
      ok: false,
      error: 'storage-failed',
    });
  });
});
