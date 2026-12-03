import { createDatabase } from '@/data/database';
import { MIGRATIONS } from '@/data/migrations';
import { openStorage } from '@/data/open-storage';
import { BACKUP_NAME, DATABASE_NAME } from '@/data/storage-deps';
import { isStorageKey } from '@/data/storage-key';
import { err, ok } from '@/domain/result';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

const origin = { day: 20_000, at: 1000, offset: 60 };
const ORPHAN = 'ee'.repeat(16);
const OTHER_KEY = 'cd'.repeat(32);

// Two whole videos with their files, and a file without a row.
async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  const ids: string[] = [];
  for (let count = 0; count < 2; count += 1) {
    const { id } = unwrap(await storage.videos.create(origin));
    unwrap(await storage.videos.markComplete(id, { durationMs: 1, sizeBytes: 100 }));
    fake.disk.videos.add(id);
    ids.push(id);
  }
  await storage.close();
  fake.disk.videos.add(ORPHAN);
  const before = [...fake.disk.videos];
  return { ...fake, ids, before };
}

type Fake = Awaited<ReturnType<typeof setUp>>;

async function change(fake: Fake, sql: string) {
  const raw = await fake.rawDatabase();
  await raw.exec(sql);
  await raw.close();
}

const states = (fake: Fake) =>
  Object.fromEntries(
    fake.disk
      .query(DATABASE_NAME, 'SELECT id, state FROM video')
      .map(({ id, state }) => [id, state]),
  );

describe('the launch cleanup', () => {
  it('deletes the files without a row, and keeps every other', async () => {
    const fake = await setUp();
    unwrap(await openStorage(fake.deps));
    expect([...fake.disk.videos]).toEqual(fake.ids);
    expect(Object.values(states(fake))).toEqual(['complete', 'complete']);
  });

  it('marks a video without its file as missing, and only that one', async () => {
    const fake = await setUp();
    fake.disk.videos.delete(fake.ids[0] ?? '');
    unwrap(await openStorage(fake.deps));
    expect(states(fake)).toEqual({
      [fake.ids[0] ?? '']: 'missing',
      [fake.ids[1] ?? '']: 'complete',
    });
  });

  it('takes the chunks off an interrupted video without its file', async () => {
    const fake = await setUp();
    await change(fake, "UPDATE video SET state = 'interrupted', chunks = 3");
    fake.disk.videos.clear();
    unwrap(await openStorage(fake.deps));
    expect(fake.disk.query(DATABASE_NAME, 'SELECT state, chunks FROM video')).toEqual([
      { state: 'missing', chunks: null },
      { state: 'missing', chunks: null },
    ]);
  });

  it('leaves a video still recording with its file, and marks one without it as missing', async () => {
    const fake = await setUp();
    await change(fake, "UPDATE video SET state = 'recording'");
    fake.disk.videos.delete(fake.ids[0] ?? '');
    unwrap(await openStorage(fake.deps));
    expect(states(fake)).toEqual({
      [fake.ids[0] ?? '']: 'missing',
      [fake.ids[1] ?? '']: 'recording',
    });
    expect([...fake.disk.videos]).toEqual([fake.ids[1]]);
  });

  // A newer flust may keep its file elsewhere, and only that flust can tell.
  it('changes nothing about a video of an unknown version without its file', async () => {
    const fake = await setUp();
    await change(fake, "UPDATE video SET format_version = 200, state = 'interrupted', chunks = 3");
    fake.disk.videos.clear();
    unwrap(await openStorage(fake.deps));
    expect(fake.disk.query(DATABASE_NAME, 'SELECT state, chunks FROM video')).toEqual([
      { state: 'interrupted', chunks: 3 },
      { state: 'interrupted', chunks: 3 },
    ]);
  });

  it('keeps the file of a row that fails validation or has an unknown version', async () => {
    const fake = await setUp();
    await change(
      fake,
      `UPDATE video SET created_at = -1 WHERE id = '${fake.ids[0]}';
       UPDATE video SET format_version = 200 WHERE id = '${fake.ids[1]}'`,
    );
    const storage = unwrap(await openStorage(fake.deps));
    expect(unwrap(await storage.videos.list())).toHaveLength(1);
    expect([...fake.disk.videos]).toEqual(fake.ids);
  });

  it('changes nothing when the folder cannot be read, and still opens', async () => {
    const fake = await setUp();
    fake.disk.failNext('list-videos');
    expect((await openStorage(fake.deps)).ok).toBe(true);
    expect([...fake.disk.videos]).toEqual(fake.before);
    expect(Object.values(states(fake))).toEqual(['complete', 'complete']);
  });

  it('changes nothing when the rows cannot be read, and still opens', async () => {
    const fake = await setUp();
    await change(fake, 'DROP TABLE video');
    expect((await openStorage(fake.deps)).ok).toBe(true);
    expect([...fake.disk.videos]).toEqual(fake.before);
  });

  it('goes on after a file that cannot be deleted, and tries it again next time', async () => {
    const fake = await setUp();
    fake.disk.videos.add('ff'.repeat(16));
    fake.disk.failNext('remove-video', ORPHAN);
    await unwrap(await openStorage(fake.deps)).close();
    expect([...fake.disk.videos]).toEqual([...fake.ids, ORPHAN]);

    unwrap(await openStorage(fake.deps));
    expect([...fake.disk.videos]).toEqual(fake.ids);
  });

  it('still deletes the files without a row when a row cannot be marked', async () => {
    const fake = await setUp();
    await change(
      fake,
      `CREATE TRIGGER refuse BEFORE UPDATE ON video BEGIN SELECT RAISE(ABORT, 'no'); END`,
    );
    fake.disk.videos.delete(fake.ids[0] ?? '');
    expect((await openStorage(fake.deps)).ok).toBe(true);
    expect([...fake.disk.videos]).toEqual([fake.ids[1]]);
    expect(Object.values(states(fake))).toEqual(['complete', 'complete']);
  });

  // Its row is saved before its file, so its file is listed only after its row can be read.
  it('never deletes a video created between its two reads', async () => {
    const fake = await setUp();
    const created = 'dd'.repeat(16);
    let reads = 0;
    const driver: typeof fake.disk.driver = {
      async open(name, key) {
        const connection = await fake.disk.driver.open(name, key);
        return {
          ...connection,
          all: async (sql, params) => {
            const rows = await connection.all(sql, params);
            if (sql === 'SELECT id, format_version FROM video') {
              reads += 1;
              await connection.run(
                `INSERT INTO video (id, local_day, created_at, utc_offset, format_version,
                   encryption_key, state) VALUES ('${created}', 1, 0, 0, 1, '${OTHER_KEY}', 'recording')`,
              );
              fake.disk.videos.add(created);
            }
            return rows;
          },
        };
      },
    };

    unwrap(await openStorage({ ...fake.deps, driver }));
    expect(reads).toBe(1);
    expect([...fake.disk.videos]).toEqual([...fake.ids, created]);
    expect(states(fake)[created]).toBe('recording');
  });

  it('does nothing where there is no video folder', async () => {
    const fake = await setUp();
    expect((await openStorage({ ...fake.deps, videoFiles: null })).ok).toBe(true);
    expect([...fake.disk.videos]).toEqual(fake.before);
    expect(Object.values(states(fake))).toEqual(['complete', 'complete']);
  });

  it('deletes every file once the database is gone for good', async () => {
    const fake = await setUp();
    await fake.disk.files.remove(DATABASE_NAME);
    unwrap(await openStorage(fake.deps));
    expect(fake.disk.videos.size).toBe(0);
  });
});

describe('a database that fails to open', () => {
  const failures: Record<string, [string, (fake: Fake) => Promise<unknown> | void]> = {
    'the key cannot be read': ['key-unavailable', (fake) => void (fake.keyStore.failGet = true)],
    'the key is missing': ['key-missing', (fake) => void (fake.keyStore.value = null)],
    'the key is another one': [
      'database-unreadable',
      (fake) => void (fake.keyStore.value = OTHER_KEY),
    ],
    'the file is garbage': [
      'database-unreadable',
      (fake) => fake.disk.damage(DATABASE_NAME, 'garbage'),
    ],
    'the file was cut': [
      'database-unreadable',
      (fake) => fake.disk.damage(DATABASE_NAME, 'truncated'),
    ],
    'the file fails its check': [
      'database-unreadable',
      (fake) => fake.disk.damage(DATABASE_NAME, 'freelist'),
    ],
    'the file cannot be opened': [
      'database-unreadable',
      (fake) => fake.disk.failNext('open', DATABASE_NAME),
    ],
    'the disk cannot be read': [
      'storage-unavailable',
      (fake) => fake.disk.failNext('exists', DATABASE_NAME),
    ],
    'the schema is newer': ['schema-too-new', (fake) => change(fake, 'PRAGMA user_version = 99')],
    'a backup without a database cannot be checked': [
      'storage-unavailable',
      async (fake) => {
        await fake.disk.files.move(DATABASE_NAME, BACKUP_NAME);
        fake.disk.failNext('open', BACKUP_NAME);
      },
    ],
  };

  it.each(Object.entries(failures))('never deletes a video: %s', async (_, [error, fail]) => {
    const fake = await setUp();
    await fail(fake);
    expect(await openStorage(fake.deps)).toEqual(err(error));
    expect([...fake.disk.videos]).toEqual(fake.before);
  });

  it('never deletes a video: SQLCipher is missing', async () => {
    const fake = createFakeStorage({ withoutCipher: true });
    fake.disk.videos.add(ORPHAN);
    expect(await openStorage(fake.deps)).toEqual(err('cipher-unavailable'));
    expect([...fake.disk.videos]).toEqual([ORPHAN]);
  });

  it.each(['an existing', 'a new'])(
    'never deletes a video: a migration fails on %s database',
    async (database) => {
      const fake = await setUp();
      if (database === 'a new') await fake.disk.files.remove(DATABASE_NAME);
      const broken = {
        version: MIGRATIONS.length + 1,
        async up() {
          throw new Error('migration bug');
        },
      };
      expect(await openStorage(fake.deps, [...MIGRATIONS, broken])).toEqual(
        err('migration-failed'),
      );
      expect([...fake.disk.videos]).toEqual(fake.before);
    },
  );

  it('never deletes a video: the backup of a migration cannot be removed', async () => {
    const fake = await setUp();
    fake.disk.failNext('remove', BACKUP_NAME);
    const next = { version: MIGRATIONS.length + 1, up: async () => undefined };
    expect(await openStorage(fake.deps, [...MIGRATIONS, next])).toEqual(err('storage-unavailable'));
    expect([...fake.disk.videos]).toEqual(fake.before);
  });

  it('keeps the videos of a backup that is restored', async () => {
    const fake = await setUp();
    await fake.disk.files.move(DATABASE_NAME, BACKUP_NAME);
    const storage = unwrap(await openStorage(fake.deps));
    expect([...fake.disk.videos]).toEqual(fake.ids);
    expect(await storage.videos.get(unwrap(await storage.videos.list())[0]?.id ?? never())).toEqual(
      ok(expect.objectContaining({ state: 'complete' })),
    );
  });

  it('deletes no video when secure_delete cannot be turned on', async () => {
    const fake = await setUp();
    const key = fake.keyStore.value;
    if (!isStorageKey(key)) throw new Error('Expected a key');
    const driver: typeof fake.disk.driver = {
      async open(name, withKey) {
        const connection = await fake.disk.driver.open(name, withKey);
        return {
          ...connection,
          exec: async (sql) => {
            if (sql.includes('secure_delete')) throw new Error('refused');
            await connection.exec(sql);
          },
        };
      },
    };
    expect(await openStorage({ ...fake.deps, driver })).toEqual(err('storage-unavailable'));
    expect([...fake.disk.videos]).toEqual(fake.before);
    await createDatabase(await fake.disk.driver.open(DATABASE_NAME, key)).close();
  });
});

function never(): never {
  throw new Error('Expected a video');
}
