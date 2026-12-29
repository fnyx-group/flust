import type { RequestRepository } from '@/data/screen-time-settings';
import {
  common,
  covers,
  EVERYTHING,
  isNothing,
  isSameRemoval,
  requestBeforeAdding,
  type BlockedItems,
  type UnblockRequest,
} from '@/domain/app-blocks';
import { requestPhase, type ClockReading, type FilterRequestPhase } from '@/domain/filter-request';
import { MS_PER_SECOND } from '@/domain/time';
import type { AppBlocks } from '@/features/blocks/app-blocks';
import type { UnblockFailure } from '@/features/blocks/blocks-failures';
import { continuousClockDeps } from '@/features/clock/continuous-clock';
import { createElapsedClock } from '@/features/clock/elapsed-clock';
import type { TickClock } from '@/features/clock/minute-clock';
import { readFilterClock } from '@/features/filter/filter-clock';
import type { LastFailure } from '@/features/filter/filter-failures';

const SAVE_EVERY_MS = 10 * MS_PER_SECOND;

type UnblockRequestsDeps = {
  readonly repository: RequestRepository<UnblockRequest>;
  readonly unblock: AppBlocks['unblock'];
  readonly lastFailure: LastFailure<UnblockFailure>;
};

// The request with the time it had when its clock started.
type Pending = {
  readonly request: UnblockRequest;
  readonly clock: TickClock;
  savedBucket: number;
  // Its confirmation went as far as Apple's store, whatever came of it.
  tried: boolean;
};

export type ShownRequest = {
  // Whether a request made before flust opened would be known by now.
  readonly loaded: boolean;
  // Being saved or applied: nothing else changes the request meanwhile.
  readonly busy: boolean;
  // With the time left at the last tick.
  readonly request: UnblockRequest | null;
  readonly phase: FilterRequestPhase | null;
  // The same object for as long as the same request waits.
  readonly key: object | null;
};

export type UnblockRequests = ReturnType<typeof createUnblockRequests>;

// The one request to unblock, for every screen that shows it, by the rules of the filter's
// (docs/decisions/0040-filter-delay.md): saved before it shows, counted on the continuous clock,
// saved again every ten seconds, and cleared when it is cancelled, applied or expired.
//
// Two screens can be open at once, one under the other. With a request each, the one covered would
// go on with the time of before an addition, save it over the new one, and offer to confirm it. So
// no screen holds, counts or saves a request. And when it is confirmed, only what is saved at that
// moment is unblocked, if its own wait is over.
//
// Writes to storage run one after the other, in the order they are asked.
export function createUnblockRequests({ repository, unblock, lastFailure }: UnblockRequestsDeps) {
  const listeners = new Set<() => void>();
  let pending: Pending | null = null;
  let loaded = false;
  let busy = false;
  // 'uncleared': a request that is over, or that could not be saved, may still be there.
  let saved: 'unread' | 'known' | 'uncleared' = 'unread';
  // Bumped on each change, so a load, a save or a confirmation started before it never lands.
  let change = 0;
  let writes: Promise<unknown> = Promise.resolve();
  let settling: Promise<void> | null = null;
  let counting: { readonly clock: TickClock; readonly stop: () => void } | null = null;
  let shown: ShownRequest = { loaded, busy, request: null, phase: null, key: null };

  function write<R>(task: () => Promise<R>): Promise<R> {
    const next = writes.then(task, task);
    writes = next.catch(() => undefined);
    return next;
  }

  // Tells the screens only of a change: one that is hidden stops listening and listens again each time.
  function publish() {
    const request = pending === null ? null : withTimeLeft(pending.request, pending.clock.now());
    const same = shown.loaded === loaded && shown.busy === busy && shown.key === pending;
    if (same && shown.request?.leftMs === request?.leftMs) return;
    shown = {
      loaded,
      busy,
      request,
      phase: request === null ? null : requestPhase(request),
      key: pending,
    };
    for (const listener of [...listeners]) listener();
  }

  // Counts while a screen shows the request. With none, the clock still tells the time when asked.
  function count() {
    const clock = listeners.size === 0 ? null : (pending?.clock ?? null);
    if (clock !== (counting?.clock ?? null)) {
      counting?.stop();
      counting = clock === null ? null : { clock, stop: clock.subscribe(tick) };
    }
  }

  function tick() {
    const current = pending;
    if (current === null) return;
    const { leftMs } = withTimeLeft(current.request, current.clock.now());
    if (leftMs === 0) {
      // After the tick, which starts the timer of the next one.
      void Promise.resolve().then(() => {
        if (pending === current) clear();
      });
      return;
    }
    const bucket = Math.ceil(leftMs / SAVE_EVERY_MS);
    const at = readFilterClock();
    // Without a clock, the last save stays, and the time since then still counts from it.
    if (bucket !== current.savedBucket && !busy && at !== null) {
      current.savedBucket = bucket;
      void write(() => repository.saveRequest({ ...current.request, leftMs }, at));
    }
    publish();
  }

  function replace(request: UnblockRequest | null) {
    pending =
      request === null
        ? null
        : {
            request,
            clock: createElapsedClock(continuousClockDeps),
            savedBucket: Math.ceil(request.leftMs / SAVE_EVERY_MS),
            tried: false,
          };
    count();
    publish();
  }

  async function wipe(): Promise<boolean> {
    saved = 'uncleared';
    const started = change;
    const cleared = await write(() => repository.clearRequest());
    if (cleared.ok && started === change) saved = 'known';
    return cleared.ok;
  }

  function clear() {
    change += 1;
    lastFailure.begin();
    void wipe();
    replace(null);
  }

  // Ends the request, and says why.
  function giveUp(failure: UnblockFailure) {
    clear();
    lastFailure.end(lastFailure.begin(), failure);
  }

  async function load() {
    const started = change;
    let read = true;
    const result = await write(() =>
      repository.loadRequest(() => {
        const at = readFilterClock();
        read = at !== null;
        return at;
      }),
    );
    loaded = true;
    if (started !== change || !result.ok || !read) {
      publish();
      return;
    }
    saved = 'known';
    if (result.value !== null && requestPhase(result.value).phase === 'expired') clear();
    else replace(result.value);
  }

  // What is saved, read once, and a request that is over cleared again if it could not be.
  function settle(): Promise<void> {
    settling ??= (async () => {
      await writes;
      if (saved === 'unread') await load();
      // Not over a request being saved.
      else if (saved === 'uncleared' && pending === null && !busy) await wipe();
    })().finally(() => {
      settling = null;
    });
    return settling;
  }

  function start(): { asked: number; turn: number } | null {
    if (busy) return null;
    busy = true;
    change += 1;
    publish();
    return { asked: change, turn: lastFailure.begin() };
  }

  function end() {
    busy = false;
    publish();
  }

  function latest(): UnblockRequest | null {
    if (pending === null) return null;
    const request = withTimeLeft(pending.request, pending.clock.exactNow());
    return request.leftMs === 0 ? null : request;
  }

  // In the place of the request there is, if any. Whether it is saved.
  async function ask(next: UnblockRequest): Promise<boolean> {
    const started = start();
    if (started === null) return false;
    const at = readFilterClock();
    const written = at === null ? null : await write(() => repository.saveRequest(next, at));
    const lands = started.asked === change;
    if (lands && written?.ok === true) {
      saved = 'known';
      replace(next);
    } else if (lands) {
      // It may have been written all the same.
      if (written !== null) saved = 'uncleared';
      lastFailure.end(started.turn, 'saveFailed');
    }
    end();
    return lands && written?.ok === true;
  }

  return {
    shown: () => shown,
    subscribe(listener: () => void) {
      listeners.add(listener);
      count();
      tick();
      void settle();
      return () => {
        listeners.delete(listener);
        count();
      };
    },
    // The request with the time it has left now, or null once it is over.
    latest,
    async known(): Promise<UnblockRequest | null> {
      await settle();
      return latest();
    },
    ask,
    cancel: clear,
    // Before `added` is blocked: a request that would take it out starts its wait again, and is saved
    // so first, for flust to be closed at any moment. One that cannot be read is dropped, and so is
    // one that the screens do not show. False when that cannot be saved: nothing may be added.
    async beforeAdding(added: BlockedItems): Promise<boolean> {
      await settle();
      if (saved !== 'known' && pending === null && (busy || !(await wipe()))) return false;
      const current = latest();
      const restarted = current === null ? null : requestBeforeAdding(current, added);
      const next = restarted ?? (saved === 'known' ? null : current);
      return next === null || ask(next);
    },
    // What is blocked was read. A request for values that Apple's store no longer has can never go
    // through. It says so, unless they went with its own confirmation, whose answer was only late.
    compare(held: BlockedItems) {
      if (pending === null || busy) return;
      const { removal } = pending.request;
      if (removal === EVERYTHING || covers(held, removal)) return;
      if (pending.tried && isNothing(common(held, removal))) clear();
      else giveUp('changed');
    },
    async confirm() {
      const current = pending;
      if (current === null || shown.phase?.phase !== 'confirm') return;
      const started = start();
      if (started === null) return;
      let refused = false;
      const outcome = await unblock(async () => {
        const stored = await write(() => repository.loadRequest(readClockSinceLaunch));
        const request = stored.ok ? stored.value : null;
        const ready =
          started.asked === change &&
          request !== null &&
          requestPhase(request).phase === 'confirm' &&
          isSameRemoval(request.removal, current.request.removal);
        refused = !ready;
        current.tried ||= ready;
        return ready ? request.removal : null;
      });
      // Cancelled or expired meanwhile: the screen already shows what is left.
      if (started.asked === change) {
        // What is saved is the request, whatever was shown.
        if (refused) await load();
        if (outcome === 'off') clear();
        else if (outcome === 'changed') giveUp(outcome);
        else lastFailure.end(lastFailure.begin(), outcome === 'kept' ? 'kept' : 'unconfirmed');
      }
      end();
    },
  };
}

// For what flust read or saved since it was opened: the phone has not restarted meanwhile, so the date
// says nothing of the time that passed, and moving it must not end a request that is ready.
function readClockSinceLaunch(): ClockReading | null {
  const at = readFilterClock();
  return at === null ? null : { ...at, wall: 0 };
}

const withTimeLeft = (request: UnblockRequest, elapsedMs: number): UnblockRequest => ({
  ...request,
  leftMs: Math.max(0, request.leftMs - elapsedMs),
});
