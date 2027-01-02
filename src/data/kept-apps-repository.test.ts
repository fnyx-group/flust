import { openStorage } from '@/data/open-storage';
import { EVERYTHING } from '@/domain/app-blocks';
import { requestWeakening } from '@/domain/filter-request';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

const AT = { wall: Date.UTC(2027, 0, 2, 21), elapsed: 3_600_000, boot: null };

const open = async () => unwrap(await openStorage(createFakeStorage().deps));

it('keeps its request apart from those of the filter and of the blocked apps', async () => {
  const { keptApps, filter, blocks } = await open();
  unwrap(await filter.saveRequest(requestWeakening('filter'), AT));
  unwrap(await blocks.saveRequest({ removal: EVERYTHING, leftMs: 50_000 }, AT));
  unwrap(await keptApps.saveRequest({ leftMs: 60_000 }, AT));

  const read = () => ({ ...AT, elapsed: AT.elapsed + 10_000 });
  expect(unwrap(await keptApps.loadRequest(read))).toEqual({ leftMs: 50_000 });
  unwrap(await keptApps.clearRequest());
  expect(unwrap(await keptApps.loadRequest(read))).toBeNull();
  expect(unwrap(await filter.loadRequest(read))).toMatchObject({ kind: 'filter' });
  expect(unwrap(await blocks.loadRequest(read))).toMatchObject({ removal: EVERYTHING });
});

it('keeps what is wanted apart too', async () => {
  const { keptApps, filter, blocks } = await open();
  unwrap(await keptApps.saveWanted(true));
  expect(unwrap(await keptApps.loadWanted())).toBe('on');
  expect(unwrap(await filter.loadWanted())).toBeNull();
  expect(unwrap(await blocks.loadWanted())).toBeNull();
  unwrap(await keptApps.saveWanted(false));
  expect(unwrap(await keptApps.loadWanted())).toBe('off');
});
