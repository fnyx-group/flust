import { openStorage } from '@/data/open-storage';
import { FILTER_CONFIRM_MS, FILTER_WAIT_MS, requestWeakening } from '@/domain/filter-request';
import { ok } from '@/domain/result';
import { MS_PER_MINUTE } from '@/domain/time';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

const NOW = { wall: Date.UTC(2026, 10, 19, 21), elapsed: 90 * MS_PER_MINUTE, boot: 3 };
const FULL = FILTER_WAIT_MS + FILTER_CONFIRM_MS;

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  return { ...fake, storage };
}

describe('filter repository', () => {
  it('has no request before one is made', async () => {
    const { storage } = await setUp();
    expect(await storage.filter.loadRequest(() => NOW)).toEqual(ok(null));
  });

  it('resumes a request with the elapsed time since it was saved, not the date', async () => {
    const { storage } = await setUp();
    expect(await storage.filter.saveRequest(requestWeakening('filter'), NOW)).toEqual(
      ok(undefined),
    );

    const later = {
      wall: NOW.wall + 600 * MS_PER_MINUTE,
      elapsed: NOW.elapsed + 4 * MS_PER_MINUTE,
      boot: 3,
    };
    expect(await storage.filter.loadRequest(() => later)).toEqual(
      ok({ kind: 'filter', leftMs: FULL - 4 * MS_PER_MINUTE }),
    );
  });

  it('resumes a request without a boot count, whatever the date says', async () => {
    const { storage } = await setUp();
    const saved = { ...NOW, boot: null };
    await storage.filter.saveRequest(requestWeakening('filter'), saved);

    const rebooted = { ...saved, wall: NOW.wall + 600 * MS_PER_MINUTE, elapsed: MS_PER_MINUTE };
    expect(await storage.filter.loadRequest(() => rebooted)).toEqual(
      ok({ kind: 'filter', leftMs: FULL - MS_PER_MINUTE }),
    );
  });

  // Read before the stored value, the clock could be behind a save that landed in between, which
  // reads as a reboot without a boot count, and would count the phone's whole uptime.
  it('reads the clock after the stored value', async () => {
    const { storage } = await setUp();
    let elapsed = NOW.elapsed;
    const readClock = () => ({ ...NOW, elapsed, boot: null });
    await storage.filter.saveRequest(requestWeakening('filter'), readClock());

    const loading = storage.filter.loadRequest(readClock);
    elapsed += MS_PER_MINUTE;
    expect(await loading).toEqual(ok({ kind: 'filter', leftMs: FULL - MS_PER_MINUTE }));
  });

  it('shows no request while the clock cannot be read, and keeps it', async () => {
    const { storage } = await setUp();
    await storage.filter.saveRequest(requestWeakening('filter'), NOW);

    expect(await storage.filter.loadRequest(() => null)).toEqual(ok(null));
    expect(await storage.filter.loadRequest(() => NOW)).toEqual(
      ok({ kind: 'filter', leftMs: FULL }),
    );
  });

  it('forgets a cleared request', async () => {
    const { storage } = await setUp();
    await storage.filter.saveRequest(requestWeakening('youtube'), NOW);

    expect(await storage.filter.clearRequest()).toEqual(ok(undefined));
    expect(await storage.filter.loadRequest(() => NOW)).toEqual(ok(null));
  });

  it('reads a damaged value as no request', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.run("INSERT INTO setting (key, value) VALUES ('filter-request', 'garbage')");
    await raw.close();

    expect(await storage.filter.loadRequest(() => NOW)).toEqual(ok(null));
  });

  it('has no choice until it is told one, then keeps the last', async () => {
    const { storage } = await setUp();
    expect(await storage.filter.loadWanted()).toEqual(ok(null));

    unwrap(await storage.filter.saveWanted(true));
    expect(await storage.filter.loadWanted()).toEqual(ok('on'));

    unwrap(await storage.filter.saveWanted(false));
    expect(await storage.filter.loadWanted()).toEqual(ok('off'));

    unwrap(await storage.filter.clearWanted());
    expect(await storage.filter.loadWanted()).toEqual(ok(null));
  });

  it('takes a choice it does not know for none', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.run("INSERT INTO setting (key, value) VALUES ('filter-wanted', 'maybe')");
    await raw.close();
    expect(await storage.filter.loadWanted()).toEqual(ok(null));
  });

  it('says so when the choice cannot be read or saved', async () => {
    const { storage } = await setUp();
    await storage.close();
    expect((await storage.filter.loadWanted()).ok).toBe(false);
    expect((await storage.filter.saveWanted(true)).ok).toBe(false);
    expect((await storage.filter.clearWanted()).ok).toBe(false);
  });
});
