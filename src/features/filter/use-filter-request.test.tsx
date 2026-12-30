import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useSyncExternalStore, type PropsWithChildren } from 'react';

import type { FilterRepository } from '@/data/filter-repository';
import type { Storage } from '@/data/open-storage';
import { FILTER_CONFIRM_MS, FILTER_WAIT_MS, type FilterRequest } from '@/domain/filter-request';
import { err, ok, type Result } from '@/domain/result';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/domain/time';
import type { WeakenOutcome } from '@/features/filter/app-filter';
import { watchFilterStatus } from '@/features/filter/filter-changes';
import * as filterClock from '@/features/filter/filter-clock';
import { filterFailures } from '@/features/filter/filter-failures';
import { appFilter } from '@/features/filter/filter-native';
import { useFilterRequest } from '@/features/filter/use-filter-request';
import { flustPrivacy } from '@/features/shared/flust-privacy';
import { StorageContext } from '@/features/storage/storage-context';

jest.mock('@/features/filter/filter-native', () => {
  const filter = { weaken: jest.fn(async () => 'off'), status: jest.fn() };
  return { appFilter: () => filter };
});

jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: jest.fn(() => performance.now()) },
}));

const elapsedMs = flustPrivacy?.elapsedMs as jest.Mock;
const READY: FilterRequest = { kind: 'filter', leftMs: FILTER_CONFIRM_MS / 2 };

const stop = appFilter({} as FilterRepository).weaken as jest.Mock;

function repository(overrides: Partial<FilterRepository> = {}): FilterRepository {
  return {
    loadRequest: jest.fn(async () => ok(null)),
    saveRequest: jest.fn(async () => ok(undefined)),
    clearRequest: jest.fn(async () => ok(undefined)),
    loadWanted: jest.fn(async () => ok('on' as const)),
    clearWanted: jest.fn(async () => ok(undefined)),
    saveWanted: jest.fn(async () => ok(undefined)),
    ...overrides,
  };
}

const SCREEN = {};

async function render(filter: FilterRepository) {
  const storage = { filter } as unknown as Storage;
  const wrapper = ({ children }: PropsWithChildren) => (
    <StorageContext value={storage}>{children}</StorageContext>
  );
  return renderHook(
    () => ({
      ...useFilterRequest(() => undefined),
      failure: useSyncExternalStore(
        watchFilterStatus,
        () => filterFailures(filter).request.current(SCREEN)?.failure ?? null,
      ),
    }),
    { wrapper },
  );
}

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

describe('useFilterRequest', () => {
  beforeEach(() => stop.mockClear());

  // The request used to show, and its countdown to run, before the save had landed.
  it('shows a request only once it is saved', async () => {
    const save = deferred<Result<void, 'storage-failed'>>();
    const saveRequest = jest.fn(() => save.promise);
    const { result } = await render(repository({ saveRequest }));

    let asking: Promise<void> = Promise.resolve();
    await act(async () => {
      asking = result.current.ask('filter');
    });
    expect(result.current.pending).toBeNull();
    expect(result.current.busy).toBe(true);

    await act(async () => {
      save.resolve(ok(undefined));
      await asking;
    });
    expect(result.current.pending).toMatchObject({ kind: 'filter', phase: 'waiting' });
    expect(result.current.busy).toBe(false);
    expect(result.current.failure).toBeNull();
  });

  // The countdown used to run even though the request was lost at the next start.
  it('shows no wait for a request that could not be saved', async () => {
    const saveRequest = jest.fn(async () => err('storage-failed' as const));
    const { result } = await render(repository({ saveRequest }));

    await act(() => result.current.ask('filter'));

    expect(result.current.pending).toBeNull();
    expect(result.current.failure).toBe('saveFailed');
  });

  // Saved with a wrong time, the wait could end at the next start.
  it('makes no request while the clock cannot be read', async () => {
    const readClock = jest.spyOn(filterClock, 'readFilterClock').mockReturnValue(null);
    const saveRequest = jest.fn(async () => ok(undefined));
    const { result } = await render(repository({ saveRequest }));

    await act(() => result.current.ask('filter'));
    readClock.mockRestore();

    expect(saveRequest).not.toHaveBeenCalled();
    expect(result.current.pending).toBeNull();
    expect(result.current.busy).toBe(false);
    expect(result.current.failure).toBe('saveFailed');
  });

  it('ignores a second request while the first is being saved', async () => {
    const save = deferred<Result<void, 'storage-failed'>>();
    const saveRequest = jest.fn((_request: FilterRequest) => save.promise);
    const { result } = await render(repository({ saveRequest }));

    let first: Promise<void> = Promise.resolve();
    await act(async () => {
      first = result.current.ask('filter');
    });
    await act(() => result.current.ask('youtube'));
    await act(async () => {
      save.resolve(ok(undefined));
      await first;
    });

    // The countdown saves the shown request again as it starts.
    expect(saveRequest.mock.calls.map(([saved]) => saved.kind)).not.toContain('youtube');
    expect(result.current.pending?.kind).toBe('filter');
  });

  // Of the filter as it reads now, whatever a screen shows.
  describe('dropped once what it is about is off', () => {
    const status = appFilter({} as FilterRepository).status as jest.Mock;
    const reads = (enabled: boolean, youtubeStrict: boolean) =>
      status.mockReturnValue({ available: true, running: enabled, enabled, youtubeStrict });
    const waiting = (kind: FilterRequest['kind']) =>
      jest.fn(async () => ok({ kind, leftMs: FILTER_WAIT_MS }));

    it.each([
      ['filter', true, true, false],
      ['filter', true, false, false],
      ['filter', false, true, true],
      ['youtube', true, true, false],
      ['youtube', true, false, true],
      ['youtube', false, true, true],
    ] as const)('%s, filter on: %s, Strict YouTube: %s', async (kind, on, strict, dropped) => {
      reads(on, strict);
      const filter = repository({ loadRequest: waiting(kind) });
      const { result } = await render(filter);
      await waitFor(() => expect(result.current.pending).not.toBeNull());
      await act(async () => result.current.dropIfOver());
      expect(result.current.pending === null).toBe(dropped);
      expect(filter.clearRequest).toHaveBeenCalledTimes(dropped ? 1 : 0);
    });

    it('but not over a new one that is being saved', async () => {
      reads(true, false);
      const save = deferred<Result<void, 'storage-failed'>>();
      const saveRequest = jest.fn(() => save.promise);
      const { result } = await render(repository({ loadRequest: waiting('youtube'), saveRequest }));
      await waitFor(() => expect(result.current.pending).not.toBeNull());
      await act(async () => void result.current.ask('filter'));
      await act(async () => result.current.dropIfOver());
      await act(async () => save.resolve(ok(undefined)));
      expect(result.current.pending?.kind).toBe('filter');
      await act(async () => result.current.dropIfOver());
      expect(result.current.pending?.kind).toBe('filter');
    });
  });

  // The clear must land after the save it follows, or the cancelled request would come back.
  it('clears a request cancelled while it was being saved, after the save', async () => {
    const save = deferred<Result<void, 'storage-failed'>>();
    const calls: string[] = [];
    const saveRequest = jest.fn(async () => {
      const saved = await save.promise;
      calls.push('save');
      return saved;
    });
    const clearRequest = jest.fn(async () => {
      calls.push('clear');
      return ok(undefined);
    });
    const { result } = await render(repository({ saveRequest, clearRequest }));

    let asking: Promise<void> = Promise.resolve();
    await act(async () => {
      asking = result.current.ask('filter');
    });
    await act(async () => result.current.cancel());
    await act(async () => {
      save.resolve(ok(undefined));
      await asking;
    });
    await waitFor(() => expect(clearRequest).toHaveBeenCalled());

    expect(calls).toEqual(['save', 'clear']);
    expect(result.current.pending).toBeNull();
  });

  it('clears a request once the filter is off', async () => {
    const clearRequest = jest.fn(async () => ok(undefined));
    const loadRequest = jest.fn(async () => ok(READY));
    const { result } = await render(repository({ loadRequest, clearRequest }));
    await waitFor(() => expect(result.current.pending?.phase).toBe('confirm'));

    await act(() => result.current.confirm());

    expect(stop).toHaveBeenCalledWith('filter');
    expect(result.current.pending).toBeNull();
    expect(clearRequest).toHaveBeenCalled();
  });

  // The screen showed the request as applied while the filter stayed on.
  it('keeps the request and says so when the filter could not be turned off', async () => {
    stop.mockResolvedValueOnce('kept');
    const clearRequest = jest.fn(async () => ok(undefined));
    const loadRequest = jest.fn(async () => ok(READY));
    const { result } = await render(repository({ loadRequest, clearRequest }));
    await waitFor(() => expect(result.current.pending?.phase).toBe('confirm'));

    await act(() => result.current.confirm());

    expect(result.current.pending).toMatchObject({ kind: 'filter', phase: 'confirm' });
    expect(result.current.failure).toBe('failed.filter');
    expect(clearRequest).not.toHaveBeenCalled();
  });

  it('keeps the request and does not say that the filter stays on when nothing tells', async () => {
    stop.mockResolvedValueOnce('unknown');
    const loadRequest = jest.fn(async () => ok(READY));
    const { result } = await render(repository({ loadRequest }));
    await waitFor(() => expect(result.current.pending?.phase).toBe('confirm'));

    await act(() => result.current.confirm());

    expect(result.current.pending).toMatchObject({ kind: 'filter', phase: 'confirm' });
    expect(result.current.failure).toBe('unconfirmed');
  });

  // Whatever the screen shows, what is saved decides.
  it.each<[string, Result<FilterRequest | null, 'storage-failed'>]>([
    ['gone', ok(null)],
    ['another one', ok({ ...READY, kind: 'youtube' })],
    ['one that still waits', ok({ ...READY, leftMs: FILTER_CONFIRM_MS + MS_PER_MINUTE })],
    ['not readable', err('storage-failed')],
  ])('turns nothing off when the saved request is %s', async (_, saved) => {
    const loadRequest = jest.fn(async (): Promise<typeof saved> => saved);
    loadRequest.mockResolvedValueOnce(ok(READY));
    const { result } = await render(repository({ loadRequest }));
    await waitFor(() => expect(result.current.pending?.phase).toBe('confirm'));

    await act(() => result.current.confirm());

    expect(stop).not.toHaveBeenCalled();
    expect(result.current.failure).toBe('failed.filter');
    if (saved.ok) expect(result.current.pending?.kind).toBe(saved.value?.kind);
  });

  it('applies a request once when it is confirmed twice', async () => {
    const stopped = deferred<WeakenOutcome>();
    stop.mockReturnValueOnce(stopped.promise);
    const loadRequest = jest.fn(async () => ok(READY));
    const { result } = await render(repository({ loadRequest }));
    await waitFor(() => expect(result.current.pending?.phase).toBe('confirm'));

    let first: Promise<void> = Promise.resolve();
    await act(async () => {
      first = result.current.confirm();
    });
    expect(result.current.busy).toBe(true);
    await act(() => result.current.confirm());
    await act(async () => {
      stopped.resolve('off');
      await first;
    });

    expect(stop).toHaveBeenCalledTimes(1);
    expect(result.current.busy).toBe(false);
  });

  it('ignores the result of a stop for a request cancelled meanwhile', async () => {
    const stopped = deferred<WeakenOutcome>();
    stop.mockReturnValueOnce(stopped.promise);
    const loadRequest = jest.fn(async () => ok(READY));
    const { result } = await render(repository({ loadRequest }));
    await waitFor(() => expect(result.current.pending?.phase).toBe('confirm'));

    let confirming: Promise<void> = Promise.resolve();
    await act(async () => {
      confirming = result.current.confirm();
    });
    await act(async () => result.current.cancel());
    await act(async () => {
      stopped.resolve('kept');
      await confirming;
    });

    expect(result.current.pending).toBeNull();
    expect(result.current.failure).toBeNull();
  });
});

describe('the countdown of a request, on a phone up for 24 minutes', () => {
  const FULL = FILTER_WAIT_MS + FILTER_CONFIRM_MS;
  let uptime = 0;

  beforeEach(() => {
    jest.useFakeTimers();
    uptime = 24 * MS_PER_MINUTE;
    elapsedMs.mockImplementation(() => uptime);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    elapsedMs.mockImplementation(() => performance.now());
  });

  async function pass(seconds: number) {
    for (let i = 0; i < seconds; i += 1) {
      await act(async () => {
        uptime += MS_PER_SECOND;
        await jest.advanceTimersByTimeAsync(MS_PER_SECOND);
      });
    }
  }

  async function ask() {
    const saveRequest = jest.fn(async (_request: FilterRequest) => ok(undefined));
    const { result } = await render(repository({ saveRequest }));
    await act(() => result.current.ask('filter'));
    return { result, saved: () => saveRequest.mock.calls.map(([request]) => request.leftMs) };
  }

  // One second at 0 used to count the 24 minutes, open the confirmation and save it.
  it('does not move while the clock answers 0, nor jump afterwards', async () => {
    const { result, saved } = await ask();
    await pass(2);

    elapsedMs.mockImplementation(() => 0);
    await pass(1);
    expect(result.current.pending).toMatchObject({ waitMs: FILTER_WAIT_MS - 2 * MS_PER_SECOND });

    elapsedMs.mockImplementation(() => uptime);
    await pass(12);
    expect(result.current.pending).toEqual({
      kind: 'filter',
      phase: 'waiting',
      waitMs: FILTER_WAIT_MS - 15 * MS_PER_SECOND,
    });
    expect(Math.min(...saved())).toBeGreaterThan(FULL - 16 * MS_PER_SECOND);
  });

  it('saves nothing while the clock of the save cannot be read, then saves again', async () => {
    const { saved } = await ask();
    await pass(1);
    const before = saved().length;

    const readClock = jest.spyOn(filterClock, 'readFilterClock').mockReturnValue(null);
    await pass(15);
    expect(saved()).toHaveLength(before);

    readClock.mockRestore();
    await pass(10);
    expect(saved()).toHaveLength(before + 1);
  });
});
