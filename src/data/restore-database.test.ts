import type { BackupSnapshot } from '@/data/backup-repository';
import { latestVersion } from '@/data/migrate';
import { MIGRATIONS } from '@/data/migrations';
import type { Migration } from '@/data/migrations/migration';
import { openStorage } from '@/data/open-storage';
import { checkBackup, commitRestore, prepareRestore } from '@/data/restore-database';
import {
  BACKUP_NAME,
  BACKUP_TEMP_NAME,
  DATABASE_NAME,
  type DatabaseDriver,
} from '@/data/storage-deps';
import type { LockSettings } from '@/domain/lock';
import { DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders';
import { err, ok } from '@/domain/result';
import { MAX_TIMESTAMP, MS_PER_MINUTE } from '@/domain/time';
import { parseTrustedPerson } from '@/domain/trusted-person';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';

const NOW = Date.UTC(2026, 11, 12, 18, 0);
const START = Date.UTC(2026, 10, 1);

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  return { ...fake, storage };
}

// A phone with a journey, a lapse, a note, a rank and three settings, and its snapshot.
async function backedUp() {
  const fake = await setUp();
  await seedJourney(fake, journeyOf(START));
  const raw = await fake.rawDatabase();
  await raw.run('INSERT INTO lapse (id, at) VALUES (4, ?)', [Date.UTC(2026, 10, 20)]);
  await raw.run(
    `INSERT INTO journal_note (id, local_day, created_at, utc_offset, updated_at, title, body)
     VALUES (2, 20420, ?, 60, ?, NULL, 'Une note')`,
    [Date.UTC(2026, 10, 21), Date.UTC(2026, 10, 22)],
  );
  await raw.run("INSERT INTO unlocked_rank (rank_id) VALUES ('novice')");
  await raw.close();
  unwrap(await fake.storage.settings.saveLanguage('fr'));
  unwrap(await fake.storage.settings.saveTheme('light'));
  unwrap(await fake.storage.settings.savePlansHidden(true));
  unwrap(await fake.storage.lock.saveSettings({ enabled: true, delay: 0 }));
  const bytes = unwrap(await fake.storage.backup.snapshot(NOW));
  await fake.storage.close();
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

const LOCK = (enabled: boolean, minutes: number): LockSettings => ({
  enabled,
  delay: minutes * MS_PER_MINUTE,
});

function encode(snapshot: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(snapshot));
}

// Restores on another phone: prepare while its storage is open, close it, commit, open again.
async function restoreOn(fake: Awaited<ReturnType<typeof setUp>>, plain: Uint8Array) {
  const prepared = await prepareRestore(fake.deps, fake.storage, plain, MIGRATIONS);
  if (!prepared.ok) return prepared;
  await fake.storage.close();
  await commitRestore(fake.deps.files);
  return openStorage(fake.deps);
}

describe('restore', () => {
  it('replaces the data of the phone with the backup', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    await seedJourney(phone, journeyOf(Date.UTC(2026, 11, 1)));
    unwrap(await phone.storage.settings.saveLanguage('en'));

    const restored = unwrap(await restoreOn(phone, encode(snapshot)));

    expect(unwrap(await restored.journey.load())?.start).toBe(START);
    expect(unwrap(await restored.lapses.latest())?.id).toBe(4);
    expect(unwrap(await restored.journal.list()).map((note) => note.id)).toEqual([2]);
    expect(unwrap(await restored.ranks.loadUnlocked())).toEqual(['novice']);
    expect(unwrap(await restored.settings.loadLanguage())).toBe('fr');
    expect(unwrap(await restored.settings.loadTheme())).toBe('light');
    expect(unwrap(await restored.settings.loadPlansHidden())).toBe(true);
    expect(unwrap(await restored.lock.loadSettings())).toEqual({ enabled: true, delay: 0 });
    expect(phone.disk.stored.has(BACKUP_NAME)).toBe(false);
    expect(phone.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);
  });

  // A backup made before flust had a light theme.
  it('leaves no theme from a backup without one, so flust takes its default', async () => {
    const snapshot = await backedUp();
    const { theme: _, ...settings } = snapshot.settings as Record<string, string>;
    const phone = await setUp();
    unwrap(await phone.storage.settings.saveTheme('dark'));

    const restored = unwrap(await restoreOn(phone, encode({ ...snapshot, settings })));

    expect(unwrap(await restored.settings.loadLanguage())).toBe('fr');
    expect(unwrap(await restored.settings.loadTheme())).toBeNull();
  });

  // A backup made before they could be hidden, on a phone where they are.
  it('shows the plans and the reasons after a backup that does not say', async () => {
    const snapshot = await backedUp();
    const { 'plans-and-reasons': hidden, ...settings } = snapshot.settings as Record<
      string,
      string
    >;
    expect(hidden).toBe('hidden');
    const phone = await setUp();
    unwrap(await phone.storage.settings.savePlansHidden(true));

    const restored = unwrap(await restoreOn(phone, encode({ ...snapshot, settings })));

    expect(unwrap(await restored.settings.loadPlansHidden())).toBe(false);
  });

  it('keeps the reminders of an older backup, less the quote of the day that is gone', async () => {
    const snapshot = await backedUp();
    const reminders = {
      checkIn: { on: true, minute: 20 * 60 },
      riskHours: true,
      ranks: true,
      checkInSince: 20_400,
    };
    const older = JSON.stringify({ ...reminders, thought: { on: true, minute: 450 } });
    const settings = { ...(snapshot.settings as object), reminders: older };

    const restored = unwrap(await restoreOn(await setUp(), encode({ ...snapshot, settings })));

    // Nor did it hold a reminder suggested from the statistics.
    expect(unwrap(await restored.reminders.load())).toEqual({ ...reminders, harderHours: null });
    expect(unwrap(await restored.reminders.loadAnswers())).toEqual({ answered: [], day: null });
  });

  it('brings back the suggested reminder and the answers, so none is suggested twice', async () => {
    const old = await setUp();
    await seedJourney(old, journeyOf(START));
    const answers = { answered: [{ weekday: 1, slot: 5 }], day: 20_400 } as const;
    const harderHours = { on: true, weekday: 1, minute: 1170 } as const;
    const settings = { ...DEFAULT_REMINDER_SETTINGS, harderHours };
    unwrap(await old.storage.reminders.saveAnswers(answers, settings));
    const plain = unwrap(await old.storage.backup.snapshot(START));

    const restored = unwrap(await restoreOn(await setUp(), plain));

    expect(unwrap(await restored.reminders.load())).toEqual(settings);
    expect(unwrap(await restored.reminders.loadAnswers())).toEqual(answers);
  });

  const PERSON = unwrap(
    parseTrustedPerson({ name: 'Léa', number: '06 39 98 01 23', message: 'Tu peux parler ?' }),
  );

  async function withPerson() {
    const old = await setUp();
    await seedJourney(old, journeyOf(START));
    unwrap(await old.storage.trustedPerson.save(PERSON));
    return old;
  }

  it('brings back the trusted person, in place of the one of the phone', async () => {
    const plain = unwrap(await (await withPerson()).storage.backup.snapshot(NOW));
    const phone = await setUp();
    const other = parseTrustedPerson({ name: 'Sam', number: '06 39 98 01 24', message: '' });
    unwrap(await phone.storage.trustedPerson.save(unwrap(other)));

    const restored = unwrap(await restoreOn(phone, plain));

    expect(unwrap(await restored.trustedPerson.load())).toEqual(PERSON);
  });

  it.each([
    ['a code for the phone', '{"name":"Léa","number":"**21*0639980123#"}'],
    ['nothing readable', 'Léa'],
  ])('leaves out a person with %s, and restores the rest', async (_, value) => {
    const old = await backedUp();
    const settings = { ...(old.settings as Record<string, string>), 'trusted-person': value };
    const phone = await setUp();

    const restored = unwrap(await restoreOn(phone, encode({ ...old, settings })));

    expect(unwrap(await restored.trustedPerson.load())).toBeNull();
    expect(unwrap(await restored.settings.loadLanguage())).toBe('fr');
    expect(unwrap(await restored.backup.read(NOW)).settings).not.toHaveProperty('trusted-person');
  });

  it('has nobody after a backup made before there was a trusted person', async () => {
    const restored = unwrap(await restoreOn(await withPerson(), encode(await backedUp())));

    expect(unwrap(await restored.trustedPerson.load())).toBeNull();
    expect(unwrap(await restored.settings.loadLanguage())).toBe('fr');
  });

  // The version of the schema is the one of the flust before, which leaves out a setting it does not
  // know (snapshot-codec.test.ts): it opens this backup, without the person.
  it('changes neither the format nor the schema of a backup', async () => {
    const plain = unwrap(await (await withPerson()).storage.backup.snapshot(NOW));
    const { format, schemaVersion, settings } = JSON.parse(
      new TextDecoder().decode(plain),
    ) as BackupSnapshot;

    expect({ format, schemaVersion }).toEqual({ format: 1, schemaVersion: 7 });
    expect(Object.keys(settings)).toEqual(['trusted-person']);
  });

  it.each<[string, LockSettings, LockSettings, LockSettings]>([
    ['keeps a lock that is on', LOCK(true, 1), LOCK(false, 1), LOCK(true, 1)],
    ['keeps a shorter delay', LOCK(true, 0), LOCK(true, 60), LOCK(true, 0)],
    ['keeps a longer delay', LOCK(true, 60), LOCK(true, 0), LOCK(true, 60)],
    [
      'takes the lock of the backup where none was on',
      LOCK(false, 1),
      LOCK(true, 5),
      LOCK(true, 5),
    ],
    ['leaves the lock off where neither has it on', LOCK(false, 0), LOCK(false, 5), LOCK(false, 5)],
  ])('%s', async (_, onPhone, inBackup, expected) => {
    const snapshot = await backedUp();
    const settings = { ...(snapshot.settings as object), lock: JSON.stringify(inBackup) };
    const phone = await setUp();
    unwrap(await phone.storage.lock.saveSettings(onPhone));

    const restored = unwrap(await restoreOn(phone, encode({ ...snapshot, settings })));

    expect(unwrap(await restored.lock.loadSettings())).toEqual(expected);
  });

  it('keeps the lock on over a backup that says nothing of it', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    unwrap(await phone.storage.lock.saveSettings(LOCK(true, 0)));

    const restored = unwrap(await restoreOn(phone, encode({ ...snapshot, settings: {} })));

    expect(unwrap(await restored.lock.loadSettings())).toEqual(LOCK(true, 0));
  });

  // Apple's store stays through a restore, and flust would say that what it holds blocks.
  it('keeps what is voided of the apps blocked on this phone, and it alone', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    const since = { apps: ['new'], categories: [], sites: [] };
    unwrap(await phone.storage.blocks.saveVoided(since));
    unwrap(await phone.storage.blocks.saveWanted(true));

    const restored = unwrap(await restoreOn(phone, encode(snapshot)));

    expect(unwrap(await restored.blocks.loadVoided())).toEqual(since);
    expect(unwrap(await restored.blocks.loadWanted())).toBeNull();
  });

  it('changes nothing when what is voided cannot be read', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    const blocks = { loadVoided: async () => err('storage-failed' as const) };
    const unread = { ...phone.storage, blocks };
    expect(await prepareRestore(phone.deps, unread, encode(snapshot), MIGRATIONS)).toEqual(
      err('storage-failed'),
    );
  });

  it('changes nothing when the lock of the phone cannot be read', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    const lock = { loadSettings: async () => err('storage-failed' as const) };
    const unread = { ...phone.storage, lock };

    expect(await prepareRestore(phone.deps, unread, encode(snapshot), MIGRATIONS)).toEqual(
      err('storage-failed'),
    );
    expect(phone.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);
  });

  it('starts the attempts of the lock and a request to stop the filter again', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    const raw = await phone.rawDatabase();
    await raw.run("INSERT INTO setting (key, value) VALUES ('lock-attempts', '{}')");
    await raw.run("INSERT INTO setting (key, value) VALUES ('filter-request', '{}')");
    await raw.close();

    await restoreOn(phone, encode(snapshot));

    expect(
      phone.disk.query(DATABASE_NAME, 'SELECT key FROM setting ORDER BY key').map((r) => r.key),
    ).toEqual(['language', 'lock', 'plans-and-reasons', 'theme']);
  });

  it('brings a backup of an older schema up to date', async () => {
    const snapshot = await backedUp();
    const older = { ...snapshot, schemaVersion: latestVersion(MIGRATIONS) - 1 };
    const phone = await setUp();

    const restored = unwrap(await restoreOn(phone, encode(older)));

    expect(unwrap(await restored.journey.load())?.start).toBe(START);
    expect(phone.disk.query(DATABASE_NAME, 'PRAGMA user_version')).toEqual([
      { user_version: latestVersion(MIGRATIONS) },
    ]);
  });

  it('leaves out a setting a later flust added', async () => {
    const snapshot = await backedUp();
    const later = { ...snapshot, settings: { ...(snapshot.settings as object), later: 'x' } };
    const phone = await setUp();

    await restoreOn(phone, encode(later));

    expect(phone.disk.query(DATABASE_NAME, "SELECT key FROM setting WHERE key = 'later'")).toEqual(
      [],
    );
  });

  it.each([
    ['a newer schema', (s: Record<string, unknown>) => ({ ...s, schemaVersion: 99 })],
    ['a newer format', (s: Record<string, unknown>) => ({ ...s, format: 2 })],
  ])('asks for an update for %s', async (_, change) => {
    const snapshot = await backedUp();
    const phone = await setUp();

    expect(
      await prepareRestore(phone.deps, phone.storage, encode(change(snapshot)), MIGRATIONS),
    ).toEqual({
      ok: false,
      error: 'too-new',
    });
  });

  it.each([
    ['text that is not JSON', new TextEncoder().encode('flust')],
    ['bytes that are not UTF-8', new Uint8Array([0xff, 0xfe])],
    ['JSON of another shape', encode([1, 2])],
    [
      'a table flust does not back up',
      encode({ format: 1, schemaVersion: 1, createdAt: 0, tables: { video: [] }, settings: {} }),
    ],
    [
      'a value JSON nests',
      encode({
        format: 1,
        schemaVersion: 1,
        createdAt: 0,
        tables: { journey: [{ id: { x: 1 } }] },
        settings: {},
      }),
    ],
  ])('refuses %s as not a backup', async (_, plain) => {
    const phone = await setUp();

    expect(await prepareRestore(phone.deps, phone.storage, plain, MIGRATIONS)).toEqual({
      ok: false,
      error: 'not-a-backup',
    });
  });

  it.each([
    [
      'an unknown column',
      (s: Record<string, unknown>) => withRows(s, 'lapse', [{ id: 1, at: 1, x: 2 }]),
    ],
    [
      'a value a column refuses',
      (s: Record<string, unknown>) => withRows(s, 'lapse', [{ id: 'one', at: 1 }]),
    ],
    [
      'two rows with one id',
      (s: Record<string, unknown>) =>
        withRows(s, 'lapse', [
          { id: 1, at: 1 },
          { id: 1, at: 2 },
        ]),
    ],
    ['no journey', (s: Record<string, unknown>) => withRows(s, 'journey', [])],
    [
      'a journey the app cannot read',
      (s: Record<string, unknown>) => withRows(s, 'journey', [{ id: 1, start_at: -1e20 }]),
    ],
  ])('refuses %s and keeps the data of the phone', async (_, change) => {
    const snapshot = await backedUp();
    const phone = await setUp();
    await seedJourney(phone, journeyOf(Date.UTC(2026, 11, 1)));

    expect(
      await prepareRestore(phone.deps, phone.storage, encode(change(snapshot)), MIGRATIONS),
    ).toEqual({
      ok: false,
      error: 'refused',
    });
    expect(phone.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);
    expect(unwrap(await phone.storage.journey.load())?.start).toBe(Date.UTC(2026, 11, 1));
  });

  it('restores a backup with a lapse before the start, and keeps that lapse in its row', async () => {
    const snapshot = await backedUp();
    const lapses = [
      { id: 4, at: START - 1 },
      { id: 5, at: START + 1 },
    ];
    const phone = await setUp();

    const restored = unwrap(await restoreOn(phone, encode(withRows(snapshot, 'lapse', lapses))));

    expect(unwrap(await restored.journey.load())).toEqual(journeyOf(START, [START + 1]));
    expect(unwrap(await restored.journal.list())).toHaveLength(1);
    expect(phone.disk.query(DATABASE_NAME, 'SELECT id, at FROM lapse ORDER BY id')).toEqual(lapses);
  });

  it('does not blame the backup when the phone is full', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    const driver: DatabaseDriver = {
      async open(name, key) {
        const connection = await phone.deps.driver.open(name, key);
        return {
          ...connection,
          run: async (sql, params) => {
            if (sql.includes('INTO journal_note')) {
              throw new Error('Error code 13: database or disk is full');
            }
            return connection.run(sql, params);
          },
        };
      },
    };

    expect(
      await prepareRestore({ ...phone.deps, driver }, phone.storage, encode(snapshot), MIGRATIONS),
    ).toEqual(err('storage-failed'));
    expect(phone.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);
  });

  // The migrations go through execAsync, whose errors have no code in expo-sqlite.
  it.each([
    ['blames the phone when it is full', 'database or disk is full', 'storage-failed'],
    ['blames the backup when its rows do not fit', 'NOT NULL constraint failed: x.y', 'refused'],
  ])('%s during the migrations of an older backup', async (_, words, error) => {
    const snapshot = await backedUp();
    const phone = await setUp();
    const version = latestVersion(MIGRATIONS);
    const later: Migration = {
      version: version + 1,
      up: () => Promise.reject(new Error(`Calling 'execAsync' has failed\nCaused by: ${words}`)),
    };

    expect(
      await prepareRestore(phone.deps, phone.storage, encode(snapshot), [...MIGRATIONS, later]),
    ).toEqual(err(error));
    expect(phone.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);
  });

  it('fails without the key of the phone', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    phone.keyStore.value = null;

    expect(await prepareRestore(phone.deps, phone.storage, encode(snapshot), MIGRATIONS)).toEqual({
      ok: false,
      error: 'storage-failed',
    });
  });

  it('leaves the data in use when the app stops before the commit', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    await seedJourney(phone, journeyOf(Date.UTC(2026, 11, 1)));
    unwrap(await prepareRestore(phone.deps, phone.storage, encode(snapshot), MIGRATIONS));
    await phone.storage.close();

    const reopened = unwrap(await openStorage(phone.deps));

    expect(unwrap(await reopened.journey.load())?.start).toBe(Date.UTC(2026, 11, 1));
    expect(phone.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);
  });
});

describe('check of a backup', () => {
  const HERE = Date.UTC(2026, 11, 1);

  // A phone with its own journey, and every byte and name of its files before the check.
  async function phoneInUse() {
    const phone = await setUp();
    await seedJourney(phone, journeyOf(HERE));
    unwrap(await phone.storage.settings.saveLanguage('en'));
    unwrap(await phone.storage.lock.saveSettings(LOCK(true, 5)));
    return { ...phone, before: new Map(phone.disk.stored), open: phone.disk.openConnections() };
  }

  async function expectUntouched(phone: Awaited<ReturnType<typeof phoneInUse>>) {
    expect(phone.disk.stored).toEqual(phone.before);
    expect(phone.disk.openConnections()).toBe(phone.open);
    expect(unwrap(await phone.storage.journey.load())?.start).toBe(HERE);
    expect(unwrap(await phone.storage.lock.loadSettings())).toEqual(LOCK(true, 5));
  }

  it('says when a good backup was made, and leaves nothing behind', async () => {
    const snapshot = await backedUp();
    const phone = await phoneInUse();
    const names: string[] = [];
    const driver: DatabaseDriver = {
      open: (name, key) => {
        names.push(name);
        return phone.deps.driver.open(name, key);
      },
    };
    const moves = jest.spyOn(phone.deps.files, 'move');

    expect(
      await checkBackup({ ...phone.deps, driver }, phone.storage, encode(snapshot), MIGRATIONS),
    ).toEqual(ok({ createdAt: NOW }));

    // The real one: a database was built, and never given the name that the next open looks for.
    expect(names).toEqual([BACKUP_TEMP_NAME]);
    expect(moves).not.toHaveBeenCalled();
    await expectUntouched(phone);
  });

  it.each([
    ['a fraction', 0.5],
    ['a time before 1970', -1],
    ['a time no date reaches', MAX_TIMESTAMP + 1],
  ])('gives no date for %s, which a restore takes too', async (_, createdAt) => {
    const plain = encode({ ...(await backedUp()), createdAt });
    const phone = await phoneInUse();

    expect(await checkBackup(phone.deps, phone.storage, plain, MIGRATIONS)).toEqual(
      ok({ createdAt: null }),
    );
    expect((await restoreOn(phone, plain)).ok).toBe(true);
  });

  type Change = (snapshot: Record<string, unknown>) => unknown;
  it.each<[string, Change, string | null]>([
    ['as it was made', (s) => s, null],
    ['of an older schema', (s) => ({ ...s, schemaVersion: latestVersion(MIGRATIONS) - 1 }), null],
    ['without settings', (s) => ({ ...s, settings: {} }), null],
    ['of a newer schema', (s) => ({ ...s, schemaVersion: 99 }), 'too-new'],
    ['of a newer format', (s) => ({ ...s, format: 2 }), 'too-new'],
    ['of another shape', () => [1, 2], 'not-a-backup'],
    ['with no journey', (s) => withRows(s, 'journey', []), 'refused'],
    ['with an unknown column', (s) => withRows(s, 'lapse', [{ id: 1, at: 1, x: 2 }]), 'refused'],
    ['with a value refused', (s) => withRows(s, 'lapse', [{ id: 'one', at: 1 }]), 'refused'],
    [
      'with a journey the app cannot read',
      (s) => withRows(s, 'journey', [{ id: 1, start_at: -1e20 }]),
      'refused',
    ],
  ])('takes or refuses a backup %s as a restore does', async (_, change, error) => {
    const plain = encode(change(await backedUp()));
    const phone = await phoneInUse();

    const checked = await checkBackup(phone.deps, phone.storage, plain, MIGRATIONS);

    expect(checked.ok ? null : checked.error).toBe(error);
    await expectUntouched(phone);
    const prepared = await prepareRestore(phone.deps, phone.storage, plain, MIGRATIONS);
    expect(prepared.ok ? null : prepared.error).toBe(error);
  });

  it('does not blame the backup when the phone is full, and leaves nothing behind', async () => {
    const snapshot = await backedUp();
    const phone = await phoneInUse();
    const driver: DatabaseDriver = {
      async open(name, key) {
        const connection = await phone.deps.driver.open(name, key);
        const run = () => Promise.reject(new Error('Error code 13: database or disk is full'));
        return { ...connection, run };
      },
    };

    expect(
      await checkBackup({ ...phone.deps, driver }, phone.storage, encode(snapshot), MIGRATIONS),
    ).toEqual(err('storage-failed'));
    await expectUntouched(phone);
  });

  // The process dies once the database is built, or its file cannot be deleted.
  it('leaves the data in use to the next open when the database it built stays', async () => {
    const snapshot = await backedUp();
    const phone = await phoneInUse();
    let removals = 0;
    const files = {
      ...phone.deps.files,
      remove: async (name: string) => {
        removals += 1;
        if (removals > 1) throw new Error('Not deleted');
        return phone.deps.files.remove(name);
      },
    };

    expect(
      await checkBackup({ ...phone.deps, files }, phone.storage, encode(snapshot), MIGRATIONS),
    ).toEqual(ok({ createdAt: NOW }));
    expect(phone.disk.stored.has(BACKUP_TEMP_NAME)).toBe(true);
    await phone.storage.close();
    const reopened = unwrap(await openStorage(phone.deps));

    expect(unwrap(await reopened.journey.load())?.start).toBe(HERE);
    expect(unwrap(await reopened.settings.loadLanguage())).toBe('en');
    expect([...phone.disk.stored.keys()]).toEqual([DATABASE_NAME]);
  });
});

function withRows(snapshot: Record<string, unknown>, table: string, rows: unknown[]) {
  return { ...snapshot, tables: { ...(snapshot.tables as object), [table]: rows } };
}
