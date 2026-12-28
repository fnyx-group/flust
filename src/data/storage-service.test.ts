import {
  BACKUP_TEMP_NAME,
  DATABASE_NAME,
  type DatabaseDriver,
  type StorageDeps,
} from '@/data/storage-deps';
import { createStorageService } from '@/data/storage-service';
import { err, ok } from '@/domain/result';
import { createEraseSteps, STEP_LIMIT_MS } from '@/lib/erase-steps';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';

// Holds the next database open until released, as a slow disk could, so that a test can ask for a
// reset or a restore while an open is under way.
function holdingDeps(deps: StorageDeps) {
  let hold: { reached: () => void; held: Promise<void> } | null = null;
  const driver: DatabaseDriver = {
    ...deps.driver,
    async open(name, key) {
      const current = hold;
      hold = null;
      if (current !== null) {
        current.reached();
        await current.held;
      }
      return deps.driver.open(name, key);
    },
  };
  return {
    deps: { ...deps, driver },
    holdNextOpen() {
      let release: () => void = () => undefined;
      let reached: () => void = () => undefined;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      const isReached = new Promise<void>((resolve) => {
        reached = resolve;
      });
      hold = { reached, held };
      return { reached: isReached, release };
    },
  };
}

describe('storage service', () => {
  it('shares one open between concurrent calls, so a first launch creates a single key', async () => {
    const fake = createFakeStorage();
    const service = createStorageService(fake.deps);

    const [first, second] = await Promise.all([service.open(), service.open()]);

    expect(first).toBe(second);
    expect(fake.randomBytes.calls).toBe(1);
    expect(fake.disk.stored.get(DATABASE_NAME)?.key).toBe(fake.keyStore.value);
  });

  it('opens again once the previous open has settled', async () => {
    const fake = createFakeStorage();
    fake.keyStore.failGet = true;
    const service = createStorageService(fake.deps);
    expect((await service.open()).ok).toBe(false);

    fake.keyStore.failGet = false;

    expect((await service.open()).ok).toBe(true);
  });

  it('resets storage', async () => {
    const fake = createFakeStorage();
    const service = createStorageService(fake.deps);
    const storage = unwrap(await service.open());

    expect(await service.reset(storage)).toEqual(ok(undefined));
    expect(fake.disk.stored.size).toBe(0);
    expect(fake.disk.openConnections()).toBe(0);
  });

  it('opens only once a reset that runs has ended', async () => {
    const fake = createFakeStorage();
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const service = createStorageService(fake.deps);
    const storage = unwrap(await service.open());

    const reset = service.reset({
      close: async () => {
        await held;
        await storage.close();
      },
    });
    const opening = service.open();
    release();
    expect(await reset).toEqual(ok(undefined));

    const opened = unwrap(await opening);
    unwrap(await opened.settings.saveLanguage('fr'));
    expect(await opened.settings.loadLanguage()).toEqual(ok('fr'));
    expect([...fake.disk.stored.keys()]).toEqual([DATABASE_NAME]);
    expect(fake.disk.stored.get(DATABASE_NAME)?.key).toBe(fake.keyStore.value);
  });

  it('opens only once no reset is left, even one asked for while the open waited', async () => {
    const fake = createFakeStorage();
    const service = createStorageService(fake.deps);
    const storage = unwrap(await service.open());

    const first = service.reset(storage);
    const opening = service.open();
    const second = service.reset(null);
    expect([await first, await second]).toEqual([ok(undefined), ok(undefined)]);

    unwrap(await opening);
    expect(fake.keyStore.value).not.toBeNull();
    expect(fake.disk.stored.get(DATABASE_NAME)?.key).toBe(fake.keyStore.value);
  });

  it('lets an open under way end before a reset, then opens a database of its own key', async () => {
    const fake = createFakeStorage();
    const holding = holdingDeps(fake.deps);
    const service = createStorageService(holding.deps);
    const hold = holding.holdNextOpen();

    // A first launch has stored its key and is creating the database when the reset comes.
    const opening = service.open();
    await hold.reached;
    const reset = service.reset(null);
    hold.release();
    expect(await reset).toEqual(ok(undefined));

    const opened = unwrap(await opening);
    unwrap(await opened.settings.saveLanguage('fr'));
    expect(fake.keyStore.value).not.toBeNull();
    expect(fake.disk.stored.get(DATABASE_NAME)?.key).toBe(fake.keyStore.value);
    expect(fake.disk.openConnections()).toBe(1);
  });

  it('erases the data that an open under way was reading, and opens again on none', async () => {
    const fake = createFakeStorage();
    const holding = holdingDeps(fake.deps);
    const service = createStorageService(holding.deps);
    const first = unwrap(await service.open());
    await seedJourney(fake, journeyOf(Date.UTC(2026, 10, 1)));

    // A second mount of the app opens storage while the first one erases everything.
    const hold = holding.holdNextOpen();
    const opening = service.open();
    await hold.reached;
    const reset = service.reset(first);
    hold.release();
    expect(await reset).toEqual(ok(undefined));

    const second = unwrap(await opening);
    expect(unwrap(await second.journey.load())).toBeNull();
    expect(fake.disk.openConnections()).toBe(1);
  });

  it('runs one reset at a time', async () => {
    const fake = createFakeStorage();
    const events: string[] = [];
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const service = createStorageService(fake.deps);
    const closing = (name: string, wait: Promise<void>) => ({
      close: async () => {
        events.push(`${name} closes`);
        await wait;
      },
    });

    const first = service.reset(closing('first', held)).then(() => events.push('first ends'));
    const second = service.reset(closing('second', Promise.resolve()));
    await new Promise((resolve) => setImmediate(resolve));
    expect(events).toEqual(['first closes']);

    release();
    await Promise.all([first, second]);
    expect(events).toEqual(['first closes', 'first ends', 'second closes']);
  });

  describe('after a step that is late', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('opens nothing until a step of the erase flow has settled', async () => {
      const fake = createFakeStorage();
      const steps = createEraseSteps();
      const service = createStorageService(fake.deps, undefined, steps);
      let settle: () => void = () => undefined;
      const late = steps.run(() => new Promise<void>((resolve) => void (settle = resolve)));
      await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
      expect(await late).toBe(false);
      expect(await service.open()).toEqual(err('storage-unavailable'));
      expect(fake.disk.stored.size).toBe(0);

      settle();
      await jest.advanceTimersByTimeAsync(0);
      expect((await service.open()).ok).toBe(true);
    });

    it('opens nothing until a deletion has settled', async () => {
      const fake = createFakeStorage();
      let settle: () => void = () => undefined;
      const service = createStorageService({
        ...fake.deps,
        keyStore: {
          get: () => fake.keyStore.get(),
          set: (value) => fake.keyStore.set(value),
          remove: () =>
            new Promise((resolve) => {
              settle = () => {
                fake.keyStore.value = null;
                resolve();
              };
            }),
        },
      });
      const reset = service.reset(unwrap(await service.open()));
      await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
      expect(await reset).toEqual(err('reset-failed'));
      expect(await service.open()).toEqual(err('storage-unavailable'));

      settle();
      await jest.advanceTimersByTimeAsync(0);
      expect((await service.open()).ok).toBe(true);
      expect(fake.keyStore.value).not.toBeNull();
    });
  });

  // Android can mount the app again while a recording has its row, but not its file yet.
  it('cleans up the videos once per process', async () => {
    const fake = createFakeStorage();
    const service = createStorageService(fake.deps);
    const storage = unwrap(await service.open());
    const origin = { day: 1, at: 0, offset: 0 };
    const { id } = unwrap(await storage.videos.create(origin));

    unwrap(await service.open());
    fake.disk.videos.add(id);
    expect(await storage.videos.markComplete(id, { durationMs: 1, sizeBytes: 1 })).toEqual(
      ok(undefined),
    );

    fake.disk.videos.add('ee'.repeat(16));
    unwrap(await createStorageService(fake.deps).open());
    expect([...fake.disk.videos]).toEqual([id]);
  });

  it('cleans up at the first open that succeeds', async () => {
    const fake = createFakeStorage();
    fake.disk.videos.add('ee'.repeat(16));
    fake.keyStore.failGet = true;
    const service = createStorageService(fake.deps);
    await service.open();
    expect(fake.disk.videos.size).toBe(1);

    fake.keyStore.failGet = false;
    unwrap(await service.open());
    expect(fake.disk.videos.size).toBe(0);
  });
});

describe('storage service restore', () => {
  async function backupOf(fake: ReturnType<typeof createFakeStorage>) {
    const service = createStorageService(fake.deps);
    const storage = unwrap(await service.open());
    await seedJourney(fake, journeyOf(Date.UTC(2026, 10, 1)));
    const plain = unwrap(await storage.backup.snapshot(Date.UTC(2026, 11, 12)));
    await storage.close();
    return plain;
  }

  it('puts the restored data in place at the next open', async () => {
    const plain = await backupOf(createFakeStorage());
    const fake = createFakeStorage();
    const service = createStorageService(fake.deps);
    const storage = unwrap(await service.open());

    unwrap(await service.prepareRestore(storage, plain));
    expect(await service.commitRestore(storage)).toEqual(ok(undefined));
    const reopened = unwrap(await service.open());

    expect(unwrap(await reopened.journey.load())?.start).toBe(Date.UTC(2026, 10, 1));
  });

  it('lets an open under way end before a restore, then opens the restored data', async () => {
    const plain = await backupOf(createFakeStorage());
    const fake = createFakeStorage();
    const holding = holdingDeps(fake.deps);
    const service = createStorageService(holding.deps);
    const first = unwrap(await service.open());

    const hold = holding.holdNextOpen();
    const opening = service.open();
    await hold.reached;
    const prepared = service.prepareRestore(first, plain);
    const committed = service.commitRestore(first);
    await new Promise((resolve) => setImmediate(resolve));
    expect(fake.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);

    hold.release();
    expect(await prepared).toEqual(ok(undefined));
    expect(await committed).toEqual(ok(undefined));
    const second = unwrap(await opening);
    expect(unwrap(await second.journey.load())?.start).toBe(Date.UTC(2026, 10, 1));
  });

  it('gives up while a second mount of the app still has storage open', async () => {
    const plain = await backupOf(createFakeStorage());
    const fake = createFakeStorage();
    const service = createStorageService(fake.deps);
    const first = unwrap(await service.open());
    const second = unwrap(await service.open());

    unwrap(await service.prepareRestore(first, plain));
    expect(await service.commitRestore(first)).toEqual(err('storage-failed'));
    expect(fake.disk.stored.has(BACKUP_TEMP_NAME)).toBe(false);
    expect(unwrap(await second.journey.load())).toBeNull();
    await second.close();

    const third = unwrap(await service.open());
    unwrap(await service.prepareRestore(third, plain));
    expect(await service.commitRestore(third)).toEqual(ok(undefined));
  });
});
