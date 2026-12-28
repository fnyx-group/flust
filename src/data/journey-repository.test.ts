import * as fc from 'fast-check';

import { openStorage, type Storage } from '@/data/open-storage';
import { DATABASE_NAME } from '@/data/storage-deps';
import { err, ok } from '@/domain/result';
import { journeyFrom, journeyInput, journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';

const START = Date.UTC(2026, 0, 1);

async function setUp() {
  const fake = createFakeStorage();
  const leftOut = jest.fn();
  const storage: Storage = unwrap(
    await openStorage({ ...fake.deps, onLapseLeftOut: () => leftOut() }),
  );
  return { ...fake, storage, leftOut };
}

describe('journey repository', () => {
  it('loads nothing before a journey is saved', async () => {
    const { storage } = await setUp();
    expect(await storage.journey.load()).toEqual(ok(null));
  });

  it('loads every journey written, lapses sorted and duplicates kept', async () => {
    await fc.assert(
      fc.property(journeyInput, async (input) => {
        const fake = await setUp();
        const journey = journeyFrom(input);

        await seedJourney(fake, journey);
        expect(await fake.storage.journey.load()).toEqual(ok(journey));
      }),
      { numRuns: 50 },
    );
  });

  it('refuses to start a second journey over an existing one', async () => {
    const fake = await setUp();
    await seedJourney(fake, journeyOf(START, [START + 10]));

    await expect(seedJourney(fake, journeyOf(START + 5))).rejects.toThrow();
    expect(await fake.storage.journey.load()).toEqual(ok(journeyOf(START, [START + 10])));
  });

  // One such row used to make the whole app offer an erase, journal included.
  it.each([
    ['before the start', START - 1],
    ['before 1970', -5],
    ['at no date', Number.MAX_SAFE_INTEGER],
  ])('leaves out a lapse %s, keeps its row, and tells so', async (_, at) => {
    const { storage, rawDatabase, disk, leftOut } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START, [START + 10]));
    const raw = await rawDatabase();
    await raw.run('INSERT INTO lapse (at) VALUES (?)', [at]);
    await raw.close();

    expect(await storage.journey.load()).toEqual(ok(journeyOf(START, [START + 10])));
    expect(leftOut).toHaveBeenCalledTimes(1);
    expect(disk.query(DATABASE_NAME, 'SELECT at FROM lapse ORDER BY id')).toEqual([
      { at: START + 10 },
      { at },
    ]);
  });

  it('tells nothing when every lapse counts', async () => {
    const { storage, rawDatabase, leftOut } = await setUp();
    await seedJourney({ rawDatabase }, journeyOf(START, [START]));

    expect(await storage.journey.load()).toEqual(ok(journeyOf(START, [START])));
    expect(leftOut).not.toHaveBeenCalled();
  });

  it('reports an invalid stored timestamp as corrupted', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.run('INSERT INTO journey (id, start_at) VALUES (1, ?)', [-5]);
    await raw.close();

    expect(await storage.journey.load()).toEqual(err('journey-corrupted'));
  });

  it('reports a start of the wrong type as corrupted', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.exec(`
      DROP TABLE journey;
      CREATE TABLE journey (id INTEGER PRIMARY KEY, start_at ANY NOT NULL) STRICT;
      INSERT INTO journey (id, start_at) VALUES (1, 'yesterday');
    `);
    await raw.close();

    expect(await storage.journey.load()).toEqual(err('journey-corrupted'));
  });

  it('reports storage errors', async () => {
    const { storage } = await setUp();
    await storage.close();

    expect(await storage.journey.load()).toEqual(err('storage-failed'));
  });
});
