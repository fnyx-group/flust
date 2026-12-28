import { latestVersion } from '@/data/migrate';
import { MIGRATIONS } from '@/data/migrations';
import { openStorage } from '@/data/open-storage';
import { commitRestore, prepareRestore } from '@/data/restore-database';
import { BACKUP_NAME, BACKUP_TEMP_NAME, DATABASE_NAME } from '@/data/storage-deps';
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

// A phone with a journey, a lapse, a note, a rank and two settings, and its snapshot.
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
  unwrap(await fake.storage.lock.saveSettings({ enabled: true, delay: 0 }));
  const bytes = unwrap(await fake.storage.backup.snapshot(NOW));
  await fake.storage.close();
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

function encode(snapshot: unknown): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(snapshot));
}

// Restores on another phone: prepare while its storage is open, close it, commit, open again.
async function restoreOn(fake: Awaited<ReturnType<typeof setUp>>, plain: Uint8Array) {
  const prepared = await prepareRestore(fake.deps, plain, MIGRATIONS);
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

    expect(unwrap(await restored.reminders.load())).toEqual(reminders);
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
    ).toEqual(['language', 'lock', 'theme']);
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

    expect(await prepareRestore(phone.deps, encode(change(snapshot)), MIGRATIONS)).toEqual({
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

    expect(await prepareRestore(phone.deps, plain, MIGRATIONS)).toEqual({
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

    expect(await prepareRestore(phone.deps, encode(change(snapshot)), MIGRATIONS)).toEqual({
      ok: false,
      error: 'refused',
    });
    expect(phone.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);
    expect(unwrap(await phone.storage.journey.load())?.start).toBe(Date.UTC(2026, 11, 1));
  });

  it('fails without the key of the phone', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    phone.keyStore.value = null;

    expect(await prepareRestore(phone.deps, encode(snapshot), MIGRATIONS)).toEqual({
      ok: false,
      error: 'storage-failed',
    });
  });

  it('leaves the data in use when the app stops before the commit', async () => {
    const snapshot = await backedUp();
    const phone = await setUp();
    await seedJourney(phone, journeyOf(Date.UTC(2026, 11, 1)));
    unwrap(await prepareRestore(phone.deps, encode(snapshot), MIGRATIONS));
    await phone.storage.close();

    const reopened = unwrap(await openStorage(phone.deps));

    expect(unwrap(await reopened.journey.load())?.start).toBe(Date.UTC(2026, 11, 1));
    expect(phone.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);
  });
});

function withRows(snapshot: Record<string, unknown>, table: string, rows: unknown[]) {
  return { ...snapshot, tables: { ...(snapshot.tables as object), [table]: rows } };
}
