import type { RequestRepository } from '@/data/screen-time-settings';
import {
  requestPhase,
  type ClockReading,
  type FilterRequestPhase,
  type Waiting,
} from '@/domain/filter-request';
import { MS_PER_SECOND } from '@/domain/time';
import { continuousClockDeps } from '@/features/clock/continuous-clock';
import { createElapsedClock } from '@/features/clock/elapsed-clock';
import type { TickClock } from '@/features/clock/minute-clock';
import { readFilterClock } from '@/features/filter/filter-clock';
import type { LastFailure } from '@/features/filter/filter-failures';

const SAVE_EVERY_MS = 10 * MS_PER_SECOND;

type StoredRequestDeps<T extends Waiting, Failure> = {
  readonly repository: RequestRepository<T>;
  readonly lastFailure: LastFailure<Failure | 'saveFailed'>;
  // Whether two requests are about the same thing, whatever time they have left.
  readonly isSame: (request: T, other: T) => boolean;
  // Applies a confirmed request. `confirmed` gives the one that is saved, once its wait is over, or
  // null: nothing may be applied then. Gives why it did not go through, or null once it did.
  readonly apply: (confirmed: () => Promise<T | null>, shown: T) => Promise<Failure | null>;
  // Whether this failure is the end of the request, rather than one to confirm again.
  readonly ends?: (failure: Failure) => boolean;
};

// The request with the time it had when its clock started.
type Pending<T> = {
  readonly request: T;
  readonly clock: TickClock;
  savedBucket: number;
  // Its confirmation went as far as being applied, whatever came of it.
  tried: boolean;
};

export type ShownRequest<T> = {
  // Whether a request made before flust opened would be known by now.
  readonly loaded: boolean;
  // Being saved or applied: nothing else changes the request meanwhile, and a second tap does
  // nothing.
  readonly busy: boolean;
  // With the time left at the last tick.
  readonly request: T | null;
  readonly phase: FilterRequestPhase | null;
  // The same object for as long as the same request waits.
  readonly key: object | null;
};

export type StoredRequest<T extends Waiting, Failure> = ReturnType<
  typeof createStoredRequest<T, Failure>
>;

// A request that waits, to weaken the filter or to unblock apps, for every screen that shows it
// (docs/decisions/0040-filter-delay.md). It is counted on the continuous clock, saved again every
// ten seconds while a screen shows it, and cleared when it is cancelled, applied or expired. It
// shows only once it is saved, and stays until it is applied, so that no screen shows a wait or a
// change that did not happen.
//
// Two screens can be open at once, one under the other, as after a tap on a reminder. With a request
// each, the one covered would go on with one that was cancelled or replaced since, save it over the
// new one, and offer to confirm it. So no screen holds, counts or saves a request. And only what is
// saved when it is confirmed is applied, if its own wait is over.
//
// Writes to storage run one after the other, in the order they are asked.
export function createStoredRequest<T extends Waiting, Failure>({
  repository,
  lastFailure,
  isSame,
  apply,
  ends = () => false,
}: StoredRequestDeps<T, Failure>) {
  const listeners = new Set<() => void>();
  let pending: Pending<T> | null = null;
  let loaded = false;
  let busy = false;
  // 'uncleared': a request that is over, or that could not be saved, may still be there.
  let saved: 'unread' | 'known' | 'uncleared' = 'unread';
  // Bumped on each change, so a load, a save or a confirmation started before it never lands.
  let change = 0;
  let writes: Promise<unknown> = Promise.resolve();
  let settling: Promise<void> | null = null;
  let counting: { readonly clock: TickClock; readonly stop: () => void } | null = null;
  let shown: ShownRequest<T> = { loaded, busy, request: null, phase: null, key: null };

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
    if (bucket !== current.savedBucket && !busy) {
      current.savedBucket = bucket;
      const at = readFilterClock();
      // Without a clock, the last save stays, and the time since then still counts from it.
      if (at !== null) void write(() => repository.saveRequest({ ...current.request, leftMs }, at));
    }
    publish();
  }

  function replace(request: T | null) {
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
  function giveUp(failure: Failure) {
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

  function latest(): T | null {
    if (pending === null) return null;
    const request = withTimeLeft(pending.request, pending.clock.exactNow());
    return request.leftMs === 0 ? null : request;
  }

  // In the place of the request there is, if any. Whether it is saved.
  async function ask(next: T): Promise<boolean> {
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
    async known(): Promise<T | null> {
      await settle();
      return latest();
    },
    ask,
    cancel: clear,
    giveUp,
    // Whether the request that waits was confirmed once already.
    tried: () => pending?.tried === true,
    // For something about to be done that the request must follow first, for flust to be closed at any
    // moment: puts what `next` gives in its place, or leaves it when that is null. What is saved is
    // then the request that shows: another one that may still be there is dropped, and so is one that
    // cannot be read. False when that cannot be saved: nothing may be done.
    async replaceFirst(next: (current: T) => T | null): Promise<boolean> {
      await settle();
      if (saved !== 'known' && pending === null && (busy || !(await wipe()))) return false;
      const current = latest();
      const replaced = current === null ? null : next(current);
      const request = replaced ?? (saved === 'known' ? null : current);
      return request === null || ask(request);
    },
    async confirm() {
      const current = pending;
      if (current === null || shown.phase?.phase !== 'confirm') return;
      const started = start();
      if (started === null) return;
      let refused = false;
      const failure = await apply(async () => {
        const stored = await write(() => repository.loadRequest(readClockSinceLaunch));
        const request = stored.ok ? stored.value : null;
        const ready =
          started.asked === change &&
          request !== null &&
          requestPhase(request).phase === 'confirm' &&
          isSame(request, current.request);
        refused = !ready;
        current.tried ||= ready;
        return ready ? request : null;
      }, current.request);
      // Cancelled or expired meanwhile: the screen already shows what is left.
      if (started.asked === change) {
        // What is saved is the request, whatever was shown.
        if (refused) await load();
        if (failure === null) clear();
        else if (ends(failure)) giveUp(failure);
        else lastFailure.end(lastFailure.begin(), failure);
      }
      end();
    },
  };
}

// To read again, before it is applied, a request that flust read or saved since it was opened.
// Without a boot count, the date may only end a request as flust opens: moved later, it says nothing
// of the time that passed. With one, the date counts only for what was saved before a restart and not
// since, where it can take from the time since that restart and never add to it.
function readClockSinceLaunch(): ClockReading | null {
  const at = readFilterClock();
  return at === null || at.boot !== null ? at : { ...at, wall: 0 };
}

const withTimeLeft = <T extends Waiting>(request: T, elapsedMs: number): T => ({
  ...request,
  leftMs: Math.max(0, request.leftMs - elapsedMs),
});
