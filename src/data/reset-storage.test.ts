import { openStorage } from '@/data/open-storage';
import { resetStorage } from '@/data/reset-storage';
import { BACKUP_NAME, BACKUP_TEMP_NAME, DATABASE_NAME } from '@/data/storage-deps';
import { err, ok } from '@/domain/result';
import { createEraseSteps, STEP_LIMIT_MS } from '@/lib/erase-steps';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { NO_PROTECTION_SETTINGS } from '@test/protection';
import { seedJourney } from '@test/seed';

const OTHER_KEY = 'cd'.repeat(32);

// A database that can no longer be read, with a backup and a backup copy left next to it.
async function unreadable() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  await storage.close();
  await seedJourney(fake, journeyOf(Date.UTC(2026, 0, 1)));
  await fake.disk.files.copy(DATABASE_NAME, BACKUP_NAME);
  await fake.disk.files.copy(DATABASE_NAME, BACKUP_TEMP_NAME);
  fake.keyStore.value = OTHER_KEY;
  return fake;
}

describe('resetStorage', () => {
  it('erases the database, its backup and the key, then the next open starts fresh', async () => {
    const fake = await unreadable();

    expect(await resetStorage(fake.deps, null)).toEqual(ok(undefined));
    expect(fake.disk.stored.size).toBe(0);
    expect(fake.keyStore.value).toBeNull();

    const storage = unwrap(await openStorage(fake.deps));
    expect(await storage.journey.load()).toEqual(ok(null));
  });

  it('removes the backup even when the database stays', async () => {
    const fake = await unreadable();
    fake.disk.failNext('remove', DATABASE_NAME);

    expect(await resetStorage(fake.deps, null)).toEqual(err('reset-failed'));
    expect(fake.disk.stored.has(BACKUP_NAME)).toBe(false);
  });

  it('removes the database even when the key stays, and the next open starts fresh', async () => {
    const fake = await unreadable();
    fake.keyStore.failRemove = true;

    expect(await resetStorage(fake.deps, null)).toEqual(err('reset-failed'));
    expect(fake.disk.stored.size).toBe(0);

    fake.keyStore.failRemove = false;
    const storage = unwrap(await openStorage(fake.deps));
    expect(await storage.journey.load()).toEqual(ok(null));
  });
});

async function opened() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  return { fake, storage };
}

type Fake = ReturnType<typeof createFakeStorage>;

function expectDataGone(fake: Fake) {
  expect(fake.disk.stored.size).toBe(0);
  expect(fake.keyStore.value).toBeNull();
}

describe('resetStorage with open storage', () => {
  it('erases everything the person recorded, and a new open starts empty', async () => {
    const { fake, storage } = await opened();
    unwrap(
      await storage.onboarding.complete({
        journey: journeyOf(Date.UTC(2026, 0, 1)),
        reasons: [],
        riskMoments: [],
        plans: [],
        ...NO_PROTECTION_SETTINGS,
      }),
    );
    unwrap(await storage.settings.saveLanguage('fr'));
    const oldKey = fake.keyStore.value;

    expect(await resetStorage(fake.deps, storage)).toEqual(ok(undefined));
    expectDataGone(fake);

    const reopened = unwrap(await openStorage(fake.deps));
    expect(await reopened.journey.load()).toEqual(ok(null));
    expect(await reopened.settings.loadLanguage()).toEqual(ok(null));
    expect(fake.keyStore.value).not.toEqual(oldKey);
    await reopened.close();
  });

  it('closes, then erases the database and its key, in this order', async () => {
    const { fake, storage } = await opened();
    const events: string[] = [];
    const { files, keyStore } = fake.deps;
    const deps = {
      files: {
        ...files,
        remove: async (name: string) => {
          events.push(`remove ${name}`);
          await files.remove(name);
        },
      },
      keyStore: {
        ...keyStore,
        remove: async () => {
          events.push('remove key');
          await keyStore.remove();
        },
      },
    };
    const closing = {
      close: async () => {
        events.push('close');
        await storage.close();
      },
    };

    expect(await resetStorage(deps, closing)).toEqual(ok(undefined));
    expect(events).toEqual([
      'close',
      `remove ${BACKUP_TEMP_NAME}`,
      `remove ${BACKUP_NAME}`,
      `remove ${DATABASE_NAME}`,
      'remove key',
    ]);
  });

  it('still erases when closing fails', async () => {
    const { fake } = await opened();
    const storage = { close: () => Promise.reject(new Error('already closed')) };
    expect(await resetStorage(fake.deps, storage)).toEqual(ok(undefined));
    expectDataGone(fake);
  });
});

// Everything there is to erase: what each step deletes, as the disk and the key store see it.
async function full() {
  const { fake, storage } = await opened();
  await fake.disk.files.copy(DATABASE_NAME, BACKUP_NAME);
  await fake.disk.files.copy(DATABASE_NAME, BACKUP_TEMP_NAME);
  const left = () =>
    [...fake.disk.stored.keys(), ...(fake.keyStore.value === null ? [] : ['key'])].sort();
  return { fake, storage, left, deps: fake.deps };
}

type Full = Awaited<ReturnType<typeof full>>;

describe('resetStorage deletes all it can when one step fails', () => {
  // The step that fails, and what is then left.
  const reported: [string, (full: Full) => void, string[]][] = [
    [
      'the backup copy',
      ({ fake }) => fake.disk.failNext('remove', BACKUP_TEMP_NAME),
      [BACKUP_TEMP_NAME],
    ],
    ['the backup', ({ fake }) => fake.disk.failNext('remove', BACKUP_NAME), [BACKUP_NAME]],
    ['the database', ({ fake }) => fake.disk.failNext('remove', DATABASE_NAME), [DATABASE_NAME]],
    ['the database key', ({ fake }) => void (fake.keyStore.failRemove = true), ['key']],
    [
      'the database, its backups and its key',
      ({ fake }) => {
        for (const name of [BACKUP_TEMP_NAME, BACKUP_NAME, DATABASE_NAME]) {
          fake.disk.failNext('remove', name);
        }
        fake.keyStore.failRemove = true;
      },
      [BACKUP_TEMP_NAME, BACKUP_NAME, DATABASE_NAME, 'key'],
    ],
  ];

  it.each(reported)('%s: reports it, and the next try erases the rest', async (_, fail, rest) => {
    const all = await full();
    fail(all);

    expect(await resetStorage(all.deps, all.storage)).toEqual(err('reset-failed'));
    expect(all.left()).toEqual([...rest].sort());
    expect(all.fake.disk.openConnections()).toBe(0);

    all.fake.keyStore.failRemove = false;
    expect(await resetStorage(all.deps, null)).toEqual(ok(undefined));
    expect(all.left()).toEqual([]);
  });

  it.each([
    ['rejects', () => Promise.reject(new Error('already closed'))],
    [
      'throws',
      () => {
        throw new Error('already closed');
      },
    ],
  ])('closing storage %s: erases everything', async (_, close) => {
    const all = await full();
    expect(await resetStorage(all.deps, { close })).toEqual(ok(undefined));
    expect(all.left()).toEqual([]);
  });
});

describe('resetStorage when a step never answers', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const never = () => new Promise<never>(() => undefined);

  it('does not wait for ever for storage to close, and erases everything', async () => {
    const all = await full();
    const reset = resetStorage(all.deps, { close: never });
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    expect(await reset).toEqual(ok(undefined));
    expect(all.left()).toEqual([]);
  });

  it.each<[string, (full: Full) => Full['deps'], string[]]>([
    [
      'the database',
      ({ deps }) => ({
        ...deps,
        files: {
          ...deps.files,
          remove: (name) => (name === DATABASE_NAME ? never() : deps.files.remove(name)),
        },
      }),
      [DATABASE_NAME],
    ],
    [
      'the key',
      ({ deps, fake }) => ({
        ...deps,
        keyStore: { ...deps.keyStore, get: () => fake.keyStore.get(), remove: never },
      }),
      ['key'],
    ],
  ])('deletes the rest when %s does not go, and reports it', async (_, stuck, rest) => {
    const all = await full();
    const reset = resetStorage(stuck(all), all.storage);
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    expect(await reset).toEqual(err('reset-failed'));
    expect(all.left()).toEqual([...rest].sort());
  });

  // It could delete the new key, once the app has opened again.
  it('reports a deletion that is still going, even when all else is gone', async () => {
    const all = await full();
    const steps = createEraseSteps();
    const late = steps.run(never);
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    expect(await late).toBe(false);

    expect(await resetStorage(all.deps, all.storage, steps)).toEqual(err('reset-failed'));
    expect(all.left()).toEqual([]);
  });
});
