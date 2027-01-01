import { openStorage } from '@/data/open-storage';
import { err, ok } from '@/domain/result';
import { createRestoreSwap, type RestoreStep } from '@/features/storage/restore-swap';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

async function setUp({
  prepared = ok(undefined),
  committed = ok(undefined),
}: {
  prepared?: Awaited<ReturnType<Parameters<typeof createRestoreSwap>[0]['prepareRestore']>>;
  committed?: Awaited<ReturnType<Parameters<typeof createRestoreSwap>[0]['commitRestore']>>;
} = {}) {
  const events: string[] = [];
  const { lock, blocks } = unwrap(await openStorage(createFakeStorage().deps));
  const storage = { lock, blocks, close: jest.fn(async () => undefined) };
  const swap = createRestoreSwap({
    prepareRestore: async (inUse) => {
      expect(inUse.lock).toBe(lock);
      events.push('prepare');
      return prepared;
    },
    checkBackup: async (inUse) => {
      expect(inUse.lock).toBe(lock);
      events.push('check');
      return ok({ createdAt: 1 });
    },
    commitRestore: async () => {
      events.push(swap.closing() ? 'commit while closing' : 'commit');
      return committed;
    },
    pauseReminders: async () => {
      events.push('pause');
      return () => events.push('resume');
    },
    show: (step: RestoreStep) => events.push(step),
  });
  return { restore: swap.restore, check: swap.check, swap, storage, events };
}

const PLAIN = new Uint8Array([1]);

describe('restore swap', () => {
  it('prepares, then lets the screens go, closes storage and opens it on the restored data', async () => {
    const { restore, swap, storage, events } = await setUp();

    expect(await restore(storage, PLAIN)).toEqual(ok(undefined));
    expect(events).toEqual([
      'prepare',
      'pause',
      'restoring',
      'commit while closing',
      'restored',
      'resume',
    ]);
    expect(swap.closing()).toBe(false);
  });

  it('leaves the screens and the data as they were when the backup is refused', async () => {
    const { restore, storage, events } = await setUp({ prepared: err('refused') });

    expect(await restore(storage, PLAIN)).toEqual(err('refused'));
    expect(events).toEqual(['prepare']);
  });

  it('says so when storage cannot close or the database cannot move', async () => {
    const { restore, storage, events } = await setUp({ committed: err('storage-failed') });

    expect(await restore(storage, PLAIN)).toEqual(err('storage-failed'));
    expect(events).toEqual([
      'prepare',
      'pause',
      'restoring',
      'commit while closing',
      'restore-failed',
      'resume',
    ]);
  });

  it('refuses a second restore while one runs', async () => {
    const { restore, storage } = await setUp();

    const first = restore(storage, PLAIN);
    expect(await restore(storage, PLAIN)).toEqual(err('storage-failed'));
    expect(await first).toEqual(ok(undefined));
  });

  it('only checks a backup: no screen goes, storage stays open and nothing is committed', async () => {
    const { check, storage, events } = await setUp();

    expect(await check(storage, PLAIN)).toEqual(ok({ createdAt: 1 }));
    expect(events).toEqual(['check']);
    expect(storage.close).not.toHaveBeenCalled();
  });

  it('never runs a check and a restore at the same time, whichever came first', async () => {
    const { check, restore, storage, events } = await setUp();

    const restoring = restore(storage, PLAIN);
    expect(await check(storage, PLAIN)).toEqual(err('storage-failed'));
    expect(await restoring).toEqual(ok(undefined));
    expect(events).not.toContain('check');

    events.length = 0;
    const checking = check(storage, PLAIN);
    expect(await restore(storage, PLAIN)).toEqual(err('storage-failed'));
    expect(await checking).toEqual(ok({ createdAt: 1 }));
    expect(events).toEqual(['check']);

    expect(await restore(storage, PLAIN)).toEqual(ok(undefined));
  });
});
