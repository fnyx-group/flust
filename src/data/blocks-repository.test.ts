import { readBlockedItems } from '@/data/blocks-request-codec';
import { openStorage } from '@/data/open-storage';
import { SETTING_KEYS } from '@/data/setting-store';
import { EVERYTHING, NOTHING } from '@/domain/app-blocks';
import { requestWeakening } from '@/domain/filter-request';

import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

const AT = { wall: Date.UTC(2026, 11, 30, 21), elapsed: 3_600_000, boot: null };
const REMOVAL = { apps: ['{"data":"YQ=="}'], categories: [], sites: ['b'] };

async function setUp() {
  const fake = createFakeStorage();
  return { fake, storage: unwrap(await openStorage(fake.deps)) };
}

it('keeps a request to unblock, apart from the one of the filter', async () => {
  const { storage } = await setUp();
  unwrap(await storage.filter.saveRequest(requestWeakening('filter'), AT));
  unwrap(await storage.blocks.saveRequest({ removal: REMOVAL, leftMs: 60_000 }, AT));

  const read = () => ({ ...AT, elapsed: AT.elapsed + 10_000 });
  expect(unwrap(await storage.blocks.loadRequest(read))).toMatchObject({ removal: REMOVAL });

  unwrap(await storage.blocks.clearRequest());
  expect(unwrap(await storage.blocks.loadRequest(read))).toBeNull();
  expect(unwrap(await storage.filter.loadRequest(read))).toMatchObject({ kind: 'filter' });
});

it('keeps what is wanted and what is voided apart, and from the filter', async () => {
  const { storage } = await setUp();
  unwrap(await storage.blocks.saveWanted(true));
  expect(unwrap(await storage.blocks.loadWanted())).toBe('on');
  expect(unwrap(await storage.blocks.loadVoided())).toBeNull();
  expect(unwrap(await storage.filter.loadWanted())).toBeNull();

  unwrap(await storage.blocks.saveVoided(REMOVAL));
  unwrap(await storage.blocks.clearWanted());
  expect(unwrap(await storage.blocks.loadWanted())).toBeNull();
  expect(unwrap(await storage.blocks.loadVoided())).toEqual(REMOVAL);
  unwrap(await storage.blocks.clearVoided());
  expect(unwrap(await storage.blocks.loadVoided())).toBeNull();
});

it('keeps a request for everything as such, not as a list', async () => {
  const { storage } = await setUp();
  unwrap(await storage.blocks.saveRequest({ removal: EVERYTHING, leftMs: 60_000 }, AT));
  expect(unwrap(await storage.blocks.loadRequest(() => AT))).toEqual({
    removal: EVERYTHING,
    leftMs: 60_000,
  });
});

it('still says that the access was removed when what was chosen since is damaged', async () => {
  const { fake, storage } = await setUp();
  unwrap(await storage.blocks.saveVoided(REMOVAL));
  const database = await fake.rawDatabase();
  await database.run('UPDATE setting SET value = ? WHERE key = ?', [
    'garbage',
    SETTING_KEYS.blocksVoided,
  ]);
  await database.close();
  expect(unwrap(await storage.blocks.loadVoided())).toEqual(NOTHING);
});

it('reads a damaged request as none, which unblocks nothing', async () => {
  const { fake, storage } = await setUp();
  unwrap(await storage.blocks.saveRequest({ removal: REMOVAL, leftMs: 0 }, AT));
  const database = await fake.rawDatabase();
  await database.run('UPDATE setting SET value = ? WHERE key = ?', [
    JSON.stringify({ ...AT, leftMs: 0, removal: { apps: 'all' } }),
    SETTING_KEYS.blocksRequest,
  ]);
  await database.close();

  expect(unwrap(await storage.blocks.loadRequest(() => AT))).toBeNull();
});

it.each([null, [], {}, { ...NOTHING, apps: [1] }, { ...NOTHING, sites: undefined }])(
  'does not take %j for blocked items',
  (value) => {
    expect(readBlockedItems(value)).toBeNull();
  },
);
