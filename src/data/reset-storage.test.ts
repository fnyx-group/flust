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

const VIDEO = 'a0'.repeat(16);
const OTHER_VIDEO = 'b1'.repeat(16);

// A database that is open, with two videos.
async function opened() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  fake.disk.videos.add(VIDEO);
  fake.disk.videos.add(OTHER_VIDEO);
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
    expect(fake.disk.videos.size).toBe(0);

    const reopened = unwrap(await openStorage(fake.deps));
    expect(await reopened.journey.load()).toEqual(ok(null));
    expect(await reopened.settings.loadLanguage()).toEqual(ok(null));
    expect(fake.keyStore.value).not.toEqual(oldKey);
    await reopened.close();
  });

  it('stops video, closes, then erases the database, its key and the videos, in this order', async () => {
    const { fake, storage } = await opened();
    const events: string[] = [];
    const { files, keyStore, videoFiles } = fake.deps;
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
      videoFiles: {
        list: async () => (await videoFiles?.list()) ?? [],
        remove: async (name: string) => {
          events.push(`remove ${name}`);
          await videoFiles?.remove(name);
        },
      },
      stopRecorder: async () => void events.push('stop recorder'),
      stopPlayer: async () => void events.push('stop player'),
    };
    const closing = {
      close: async () => {
        events.push('close');
        await storage.close();
      },
    };

    expect(await resetStorage(deps, closing)).toEqual(ok(undefined));
    expect(events).toEqual([
      'stop recorder',
      'stop player',
      'close',
      `remove ${BACKUP_TEMP_NAME}`,
      `remove ${BACKUP_NAME}`,
      `remove ${DATABASE_NAME}`,
      'remove key',
      `remove ${VIDEO}`,
      `remove ${OTHER_VIDEO}`,
    ]);
  });

  it('still erases when closing fails', async () => {
    const { fake } = await opened();
    const storage = { close: () => Promise.reject(new Error('already closed')) };
    expect(await resetStorage(fake.deps, storage)).toEqual(ok(undefined));
    expectDataGone(fake);
    expect(fake.disk.videos.size).toBe(0);
  });

  it('deletes the other videos when one stays, reports it, and deletes it on the next try', async () => {
    const { fake, storage } = await opened();
    fake.disk.failNext('remove-video', VIDEO);

    expect(await resetStorage(fake.deps, storage)).toEqual(err('reset-failed'));
    expectDataGone(fake);
    expect([...fake.disk.videos]).toEqual([VIDEO]);

    expect(await resetStorage(fake.deps, null)).toEqual(ok(undefined));
    expect(fake.disk.videos.size).toBe(0);
  });

  it('reports a video folder that cannot be read', async () => {
    const { fake, storage } = await opened();
    fake.disk.failNext('list-videos');
    expect(await resetStorage(fake.deps, storage)).toEqual(err('reset-failed'));
    expectDataGone(fake);
    expect(fake.disk.videos.size).toBe(2);
  });

  it('works where there is no video folder', async () => {
    const { fake, storage } = await opened();
    expect(await resetStorage({ ...fake.deps, videoFiles: null }, storage)).toEqual(ok(undefined));
    expectDataGone(fake);
  });
});

// Everything there is to erase: what each step deletes, as the disk and the key store see it.
async function full() {
  const { fake, storage } = await opened();
  await fake.disk.files.copy(DATABASE_NAME, BACKUP_NAME);
  await fake.disk.files.copy(DATABASE_NAME, BACKUP_TEMP_NAME);
  const stopRecorder = jest.fn(async () => undefined);
  const stopPlayer = jest.fn(async () => undefined);
  const left = () =>
    [
      ...fake.disk.stored.keys(),
      ...(fake.keyStore.value === null ? [] : ['key']),
      ...fake.disk.videos,
    ].sort();
  return { fake, storage, left, deps: { ...fake.deps, stopRecorder, stopPlayer } };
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
      'reading the video folder',
      ({ fake }) => fake.disk.failNext('list-videos'),
      [VIDEO, OTHER_VIDEO],
    ],
    ['a video file', ({ fake }) => fake.disk.failNext('remove-video', VIDEO), [VIDEO]],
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
    expect(all.deps.stopRecorder).toHaveBeenCalled();
    expect(all.deps.stopPlayer).toHaveBeenCalled();
    expect(all.fake.disk.openConnections()).toBe(0);

    all.fake.keyStore.failRemove = false;
    expect(await resetStorage(all.deps, null)).toEqual(ok(undefined));
    expect(all.left()).toEqual([]);
  });

  it.each(['stopRecorder', 'stopPlayer'] as const)('%s: erases everything', async (hook) => {
    const all = await full();
    all.deps[hook].mockRejectedValue(new Error('stuck'));
    expect(await resetStorage(all.deps, all.storage)).toEqual(ok(undefined));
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

  it('stops video a second time and deletes the videos, even when the database stays', async () => {
    const all = await full();
    all.fake.disk.failNext('remove', DATABASE_NAME);
    all.deps.stopRecorder.mockRejectedValue(new Error('stuck'));

    expect(await resetStorage(all.deps, all.storage)).toEqual(err('reset-failed'));
    expect(all.left()).toEqual([DATABASE_NAME]);
    expect(all.deps.stopRecorder).toHaveBeenCalledTimes(2);
  });
});

describe('resetStorage when video does not stop', () => {
  afterEach(() => jest.useRealTimers());

  it.each(['stopRecorder', 'stopPlayer'] as const)(
    'erases everything anyway, and stops it again after (%s)',
    async (hook) => {
      const { fake, storage } = await opened();
      const keys: (string | null)[] = [];
      const stop = jest.fn(async () => {
        keys.push(fake.keyStore.value);
        throw new Error('stuck');
      });

      expect(await resetStorage({ ...fake.deps, [hook]: stop }, storage)).toEqual(ok(undefined));
      expectDataGone(fake);
      expect(fake.disk.videos.size).toBe(0);
      expect(keys).toEqual([expect.any(String), null]);
    },
  );

  it('still stops the player when the recorder throws at once', async () => {
    const { fake, storage } = await opened();
    const stopPlayer = jest.fn(async () => undefined);
    const stopRecorder = () => {
      throw new Error('no camera');
    };
    expect(await resetStorage({ ...fake.deps, stopRecorder, stopPlayer }, storage)).toEqual(
      ok(undefined),
    );
    expect(stopPlayer).toHaveBeenCalled();
    expectDataGone(fake);
  });

  it('does not wait for ever for a recorder that never answers', async () => {
    jest.useFakeTimers();
    const { fake, storage } = await opened();
    const stopRecorder = jest.fn(() => new Promise<void>(() => undefined));

    const reset = resetStorage({ ...fake.deps, stopRecorder }, storage);
    await jest.advanceTimersByTimeAsync(2 * STEP_LIMIT_MS);
    expect(await reset).toEqual(ok(undefined));
    expect(stopRecorder).toHaveBeenCalledTimes(2);
    expectDataGone(fake);
    expect(fake.disk.videos.size).toBe(0);
  });

  it('deletes a file the recorder wrote during the erase, once it has stopped', async () => {
    const { fake, storage } = await opened();
    let tries = 0;
    const stopRecorder = async () => {
      tries += 1;
      if (tries === 1) throw new Error('stuck');
      // It closes its file as it stops, after the first delete.
      fake.disk.videos.add(VIDEO);
    };
    expect(await resetStorage({ ...fake.deps, stopRecorder }, storage)).toEqual(ok(undefined));
    expect(fake.disk.videos.size).toBe(0);
  });

  it('reports a file that stays, with the data already gone, and the retry deletes it', async () => {
    const { fake, storage } = await opened();
    const stopRecorder = async () => {
      // Each stop makes the delete that follows it fail.
      fake.disk.failNext('remove-video', VIDEO);
      throw new Error('stuck');
    };
    expect(await resetStorage({ ...fake.deps, stopRecorder }, storage)).toEqual(
      err('reset-failed'),
    );
    expectDataGone(fake);
    expect([...fake.disk.videos]).toEqual([VIDEO]);

    expect(await resetStorage(fake.deps, null)).toEqual(ok(undefined));
    expect(fake.disk.videos.size).toBe(0);
  });

  it('lets the next launch delete a file written after the erase', async () => {
    const { fake, storage } = await opened();
    const stopRecorder = () => Promise.reject(new Error('stuck'));
    unwrap(await resetStorage({ ...fake.deps, stopRecorder }, storage));
    fake.disk.videos.add(VIDEO);

    unwrap(await openStorage(fake.deps));
    expect(fake.disk.videos.size).toBe(0);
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
    [
      'the video folder',
      ({ deps, fake }) => ({ ...deps, videoFiles: { ...fake.disk.videoFiles, list: never } }),
      [VIDEO, OTHER_VIDEO],
    ],
    [
      'a video file',
      ({ deps, fake }) => ({
        ...deps,
        videoFiles: {
          ...fake.disk.videoFiles,
          remove: (name) => (name === VIDEO ? never() : fake.disk.videoFiles.remove(name)),
        },
      }),
      [VIDEO],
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
