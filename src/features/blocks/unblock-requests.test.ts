import type { RequestRepository } from '@/data/screen-time-settings';
import { EVERYTHING, NOTHING, type BlockedItems, type UnblockRequest } from '@/domain/app-blocks';
import {
  FILTER_CONFIRM_MS,
  FILTER_WAIT_MS,
  FULL_REQUEST_MS,
  resumeRequest,
  type SavedRequest,
} from '@/domain/filter-request';
import { err, ok } from '@/domain/result';
import { MS_PER_HOUR, MS_PER_SECOND } from '@/domain/time';
import type { UnblockOutcome } from '@/features/blocks/app-blocks';
import type { UnblockFailure } from '@/features/blocks/blocks-failures';
import { createUnblockRequests } from '@/features/blocks/unblock-requests';
import * as filterClock from '@/features/filter/filter-clock';
import { createLastFailure } from '@/features/filter/filter-failures';

jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => performance.now() + 3_600_000 },
}));

const apps = (...names: string[]): BlockedItems => ({ ...NOTHING, apps: names });
const ALL: UnblockRequest = { removal: EVERYTHING, leftMs: FULL_REQUEST_MS };
const FAILED = err('storage-failed' as const);

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

// The database, over any number of launches.
function setUp(saved: SavedRequest<UnblockRequest> | null = null) {
  const disk = { saved, writes: 0, broken: false, saysFailed: false };
  const repository: RequestRepository<UnblockRequest> = {
    loadRequest: async (readClock) => {
      if (disk.broken) return FAILED;
      const now = readClock();
      return ok(disk.saved === null || now === null ? null : resumeRequest(disk.saved, now));
    },
    saveRequest: async (request, at) => {
      if (disk.broken) return FAILED;
      disk.writes += 1;
      disk.saved = { request, at };
      return disk.saysFailed ? FAILED : ok(undefined);
    },
    clearRequest: async () => {
      if (disk.broken) return FAILED;
      disk.saved = null;
      return ok(undefined);
    },
  };
  const unblocked: unknown[] = [];
  const answer: { outcome: UnblockOutcome } = { outcome: 'off' };
  function launch() {
    const lastFailure = createLastFailure<UnblockFailure>();
    const requests = createUnblockRequests({
      repository,
      lastFailure,
      unblock: async (confirmed) => {
        const removal = await confirmed();
        if (removal === null) return 'kept';
        unblocked.push(removal);
        return answer.outcome;
      },
    });
    const failure = () => lastFailure.current({})?.failure ?? null;
    return { requests, failure, leave: requests.subscribe(() => undefined) };
  }
  return { disk, launch, unblocked, answer };
}

beforeEach(() => {
  jest.useFakeTimers({ now: Date.UTC(2026, 11, 30) });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('counts for every screen that listens, and saves once for all of them', async () => {
  const { disk, launch } = setUp();
  const { requests, leave } = launch();
  const leaveSecond = requests.subscribe(() => undefined);
  await pass(0);
  expect(await requests.ask(ALL)).toBe(true);
  disk.writes = 0;
  await pass(30 * MS_PER_SECOND);
  expect(requests.shown().request?.leftMs).toBe(FULL_REQUEST_MS - 30 * MS_PER_SECOND);
  expect(disk.writes).toBe(3);
  leave();
  leaveSecond();
  // With no screen, nothing runs, and the time still counts.
  expect(jest.getTimerCount()).toBe(0);
  await pass(FILTER_WAIT_MS);
  expect(requests.latest()?.leftMs).toBe(FILTER_CONFIRM_MS - 30 * MS_PER_SECOND);
});

it('goes on in the next launch, and ends when no one confirms', async () => {
  const { disk, launch, unblocked } = setUp();
  const first = launch();
  await pass(0);
  await first.requests.ask(ALL);
  await pass(FILTER_WAIT_MS);
  first.leave();
  const { requests } = launch();
  expect(requests.shown().loaded).toBe(false);
  await pass(0);
  expect(requests.shown()).toMatchObject({ loaded: true, phase: { phase: 'confirm' } });
  await pass(FILTER_CONFIRM_MS);
  expect(requests.shown().request).toBeNull();
  expect(disk.saved).toBeNull();
  await requests.confirm();
  expect(unblocked).toEqual([]);
});

describe('confirming', () => {
  async function ready() {
    const all = setUp();
    const launched = all.launch();
    await pass(0);
    await launched.requests.ask({ ...ALL, removal: apps('a') });
    await pass(FILTER_WAIT_MS);
    return { ...all, ...launched };
  }

  it('unblocks what is saved, once', async () => {
    const { requests, unblocked, disk } = await ready();
    await Promise.all([requests.confirm(), requests.confirm()]);
    expect(unblocked).toEqual([apps('a')]);
    expect(requests.shown().request).toBeNull();
    await pass(0);
    expect(disk.saved).toBeNull();
  });

  it.each<[string, UnblockRequest]>([
    ['the same with a wait not over', { removal: apps('a'), leftMs: FILTER_CONFIRM_MS + 1 }],
    ['another one', { removal: apps('b'), leftMs: 1000 }],
    ['one for everything', { removal: EVERYTHING, leftMs: 1000 }],
  ])('unblocks nothing when what is saved is %s, and shows it', async (_, request) => {
    const { requests, unblocked, disk, failure } = await ready();
    const at = filterClock.readFilterClock();
    if (at !== null) disk.saved = { request, at };
    await requests.confirm();
    expect(unblocked).toEqual([]);
    expect(failure()).toBe('kept');
    expect(requests.shown().request).toEqual(request);
  });

  it('unblocks nothing when what is saved cannot be read', async () => {
    const { requests, unblocked, disk, failure } = await ready();
    disk.broken = true;
    await requests.confirm();
    expect(unblocked).toEqual([]);
    expect(failure()).toBe('kept');
    expect(requests.shown().busy).toBe(false);
  });

  it('is not ended by a change of the date', async () => {
    const { requests, unblocked } = await ready();
    jest.setSystemTime(Date.now() + 5 * MS_PER_HOUR);
    await requests.confirm();
    expect(unblocked).toEqual([apps('a')]);
  });

  it('unblocks nothing once cancelled', async () => {
    const { requests, unblocked, failure } = await ready();
    const confirmed = requests.confirm();
    requests.cancel();
    await confirmed;
    expect(unblocked).toEqual([]);
    expect(failure()).toBeNull();
  });

  it('ends without a word once the values are gone, and with one if they changed before', async () => {
    const late = await ready();
    late.answer.outcome = 'unknown';
    await late.requests.confirm();
    expect(late.failure()).toBe('unconfirmed');
    late.requests.compare(apps('a', 'b'));
    expect(late.requests.shown().request).not.toBeNull();
    late.requests.compare(apps('b'));
    expect(late.requests.shown().request).toBeNull();
    expect(late.failure()).toBeNull();

    const changed = await ready();
    changed.requests.compare(apps('b'));
    expect(changed.failure()).toBe('changed');
  });
});

describe('before something is added', () => {
  const NEW = apps('new');

  it('saves the full wait of a request that would take it out', async () => {
    const { disk, launch } = setUp();
    const { requests } = launch();
    await pass(0);
    await requests.ask(ALL);
    await pass(FILTER_WAIT_MS);
    expect(await requests.beforeAdding(NEW)).toBe(true);
    expect(disk.saved?.request).toEqual(ALL);
    expect(requests.shown().phase?.phase).toBe('waiting');
  });

  it('refuses when that cannot be saved, and the request stays', async () => {
    const { disk, launch } = setUp();
    const { requests } = launch();
    await pass(0);
    await requests.ask(ALL);
    await pass(FILTER_WAIT_MS);
    disk.broken = true;
    expect(await requests.beforeAdding(NEW)).toBe(false);
    expect(requests.shown().phase?.phase).toBe('confirm');
  });

  // Otherwise the next launch would find it ready, with what is new.
  it('clears again a cancelled request that is still saved, or refuses', async () => {
    const { disk, launch } = setUp();
    const { requests } = launch();
    await pass(0);
    await requests.ask(ALL);
    await pass(FILTER_WAIT_MS);
    disk.broken = true;
    requests.cancel();
    expect(await requests.beforeAdding(NEW)).toBe(false);
    disk.broken = false;
    expect(await requests.beforeAdding(NEW)).toBe(true);
    expect(disk.saved).toBeNull();
  });

  // The save may land even though it says that it failed.
  describe('after a request whose save failed, though it was written', () => {
    async function failedToAsk(first: UnblockRequest | null) {
      const all = setUp();
      const { requests, failure, leave } = all.launch();
      await pass(0);
      if (first !== null) await requests.ask(first);
      all.disk.saysFailed = true;
      expect(await requests.ask(ALL)).toBe(false);
      expect(failure()).toBe('saveFailed');
      expect(all.disk.saved?.request).toEqual(ALL);
      all.disk.saysFailed = false;
      leave();
      return { ...all, requests };
    }

    it('clears it first, or refuses', async () => {
      const { requests, disk } = await failedToAsk(null);
      disk.broken = true;
      expect(await requests.beforeAdding(NEW)).toBe(false);
      disk.broken = false;
      expect(await requests.beforeAdding(NEW)).toBe(true);
      expect(disk.saved).toBeNull();
    });

    it('saves the one that still waits in its place first, or refuses', async () => {
      const first = { removal: apps('a'), leftMs: FULL_REQUEST_MS };
      const { requests, disk } = await failedToAsk(first);
      disk.broken = true;
      expect(await requests.beforeAdding(NEW)).toBe(false);
      disk.broken = false;
      await pass(60 * MS_PER_SECOND);
      expect(await requests.beforeAdding(NEW)).toBe(true);
      const leftMs = FULL_REQUEST_MS - 60 * MS_PER_SECOND;
      expect(disk.saved?.request).toEqual({ ...first, leftMs });
      expect(requests.latest()).toEqual({ ...first, leftMs });
    });
  });

  it('drops a request that it cannot read', async () => {
    const at = { wall: Date.now(), elapsed: 1, boot: null };
    const { disk, launch } = setUp({ request: { ...ALL, leftMs: 1000 }, at });
    jest.spyOn(filterClock, 'readFilterClock').mockReturnValue(null);
    const { requests } = launch();
    expect(await requests.beforeAdding(NEW)).toBe(true);
    expect(disk.saved).toBeNull();
  });

  it('waits for a request that is still being read', async () => {
    const all = setUp();
    const first = all.launch();
    await pass(0);
    await first.requests.ask(ALL);
    await pass(FILTER_WAIT_MS);
    first.leave();
    const { requests } = all.launch();
    expect(await requests.beforeAdding(NEW)).toBe(true);
    expect(all.disk.saved?.request).toEqual(ALL);
  });
});

it('says that a request was not saved, and does not show it', async () => {
  const { disk, launch } = setUp();
  const { requests, failure } = launch();
  await pass(0);
  disk.broken = true;
  expect(await requests.ask(ALL)).toBe(false);
  expect(failure()).toBe('saveFailed');
  expect(requests.shown()).toMatchObject({ request: null, busy: false });
});
