import { readBlockedItems } from '@/data/blocks-request-codec';
import type { BlockedItems } from '@/domain/app-blocks';
import { err, ok, type Result } from '@/domain/result';
import {
  SCREEN_TIME_AUTHORIZATIONS,
  SCREEN_TIME_FAILURES,
  SCREEN_TIME_POLICIES,
  type ScreenTimeAuthorization,
  type ScreenTimeFailure,
  type ScreenTimeState,
} from '@/domain/screen-time';
import { STEP_LIMIT_MS } from '@/lib/erase-steps';

// The words of the screen around Apple's picker, which comes with none of its own.
export type PickerWords = {
  readonly title: string;
  readonly cancel: string;
  readonly done: string;
};

// modules/flust-filter on iOS: the filter (docs/decisions/0057-ios-content-filter.md), the apps the
// person blocks (docs/decisions/0071-block-apps-on-iphone.md) and the setting that keeps apps from
// being deleted (docs/decisions/0077-keep-apps-on-iphone.md), each with a store of its own.
export type NativeScreenTime = {
  // Shows nothing. `authorization` is 'not-determined', 'denied', 'approved' or 'unknown';
  // `policy`, what Apple's store holds, is 'none', 'current' or 'other'.
  getState(): Promise<unknown>;
  // The system's dialog, only after a tap. Resolves to the authorization that follows.
  requestAuthorization(): Promise<unknown>;
  // Rejects with 'not-applied' when the store does not hold the filter afterwards, once what it
  // held before is back; with 'not-cleared' or 'not-restored' when that failed too; and with
  // 'interrupted' when the filter was turned off meanwhile. A policy may be active after any of
  // them: getState says.
  turnOn(): Promise<void>;
  // Clears Apple's store, whatever the authorization, and shows nothing. Rejects with 'not-cleared'
  // when the store still holds a policy.
  turnOff(): Promise<void>;
  // The authorization, and what the store of the blocked apps holds. Shows nothing.
  getBlocks(): Promise<unknown>;
  // Apple's picker, with these items already chosen. Resolves to all that is chosen once the person
  // is done, or to nothing when they cancel or flust closes it. Changes nothing by itself.
  pickBlocks(items: BlockedItems, words: PickerWords): Promise<unknown>;
  // Closes the picker, which shows over the lock screen otherwise.
  closePicker(): Promise<void>;
  // Blocks these too, and unblocks nothing. Rejects as turnOn does.
  addBlocks(items: BlockedItems): Promise<void>;
  // Unblocks these alone, only once their request is confirmed. Rejects with 'not-applied' when the
  // store does not follow, once what it held before is back.
  removeBlocks(items: BlockedItems): Promise<void>;
  // Clears the store of the blocked apps, and leaves the filter's. Rejects as turnOff does.
  clearBlocks(): Promise<void>;
  // The same three as getState, turnOn and turnOff, for the setting that keeps apps from being
  // deleted. Its store holds 'none' or 'current'.
  getKeptApps(): Promise<unknown>;
  keepApps(): Promise<void>;
  releaseApps(): Promise<void>;
};

export type BlocksState = {
  readonly authorization: ScreenTimeAuthorization;
  readonly items: BlockedItems;
};

export type BlocksBridge = {
  // Null when Screen Time does not answer, or answers something unexpected.
  read(): Promise<BlocksState | null>;
  // Null when the person cancelled, or flust closed the picker.
  pick(
    items: BlockedItems,
    words: PickerWords,
  ): Promise<Result<BlockedItems | null, ScreenTimeFailure>>;
  add(items: BlockedItems): Promise<Result<void, ScreenTimeFailure>>;
  remove(items: BlockedItems): Promise<Result<void, ScreenTimeFailure>>;
  clear(): Promise<Result<void, ScreenTimeFailure>>;
  // The same access as the filter's, asked for on behalf of the blocked apps.
  request(): Promise<Result<ScreenTimeAuthorization, ScreenTimeFailure>>;
};

// What is on or off as a whole, over a store of its own: the filter, and the kept apps.
export type SwitchBridge = {
  // Null when Screen Time does not answer, or answers something unexpected.
  read(): Promise<ScreenTimeState | null>;
  request(): Promise<Result<ScreenTimeAuthorization, ScreenTimeFailure>>;
  turnOn(): Promise<Result<void, ScreenTimeFailure>>;
  turnOff(): Promise<Result<void, ScreenTimeFailure>>;
};

export type ScreenTimeBridge = SwitchBridge & {
  readonly blocks: BlocksBridge;
  readonly keptApps: SwitchBridge;
};

// One call at a time, in the order they are asked, and none rejects. A call that takes too long is
// given up, so that no screen waits for it for good. If it has not begun by then it never does, so
// a clear asked for by an erase cannot turn off, much later, a filter turned on since. The filter,
// the blocked apps and the kept apps each have their own turn: one that hangs does not hold another.
//
// The picker has no limit either, and holds no turn: it changes nothing.
//
// The request has no limit, since the person answers it. It waits for the calls asked before it in
// the turn of the one that asks, and none waits for it: an erase clears the store even if the answer
// never comes. A reading of the blocked apps that hangs keeps no one from turning the filter on. One
// asked for meanwhile, as by the journey that follows that erase or after a wish taken back, takes
// the same answer. In turn, it would open a dialog again after the first answer, even for a journey
// erased since.
export function createScreenTimeBridge(native: NativeScreenTime): ScreenTimeBridge {
  const blocks = createTurns();
  // The one dialog of Apple, whoever asks.
  const ask = shared(async () => readAuthorization(await native.requestAuthorization()));
  const requestAfter = (turns: ReturnType<typeof createTurns>) => {
    const asked = shared(() => turns.whole().then(ask));
    return () => settled(asked);
  };

  function createSwitch(calls: {
    getState: () => Promise<unknown>;
    turnOn: () => Promise<void>;
    turnOff: () => Promise<void>;
  }): SwitchBridge {
    const turns = createTurns();
    return {
      async read() {
        try {
          return readState(await turns.inTime(calls.getState));
        } catch {
          return null;
        }
      },
      request: requestAfter(turns),
      turnOn: () => settled(() => turns.inTime(calls.turnOn)),
      turnOff: () => settled(() => turns.inTime(calls.turnOff)),
    };
  }

  return {
    ...createSwitch({
      getState: () => native.getState(),
      turnOn: () => native.turnOn(),
      turnOff: () => native.turnOff(),
    }),
    keptApps: createSwitch({
      getState: () => native.getKeptApps(),
      turnOn: () => native.keepApps(),
      turnOff: () => native.releaseApps(),
    }),
    blocks: {
      async read() {
        try {
          return readBlocks(await blocks.inTime(() => native.getBlocks()));
        } catch {
          return null;
        }
      },
      pick: (items, words) =>
        settled(async () => {
          const chosen = await native.pickBlocks(items, words);
          if (chosen === null || chosen === undefined) return null;
          const read = readBlockedItems(chosen);
          if (read === null) throw new Error('The picker gave something unexpected.');
          return read;
        }),
      add: (items) => settled(() => blocks.inTime(() => native.addBlocks(items))),
      remove: (items) => settled(() => blocks.inTime(() => native.removeBlocks(items))),
      clear: () => settled(() => blocks.inTime(() => native.clearBlocks())),
      request: requestAfter(blocks),
    },
  };
}

// One run at a time, whose answer goes to all who ask before it ends.
function shared<T>(task: () => Promise<T>): () => Promise<T> {
  let running: Promise<T> | null = null;
  return () => {
    running ??= task().finally(() => {
      running = null;
    });
    return running;
  };
}

function createTurns() {
  let last: Promise<unknown> = Promise.resolve();

  async function inTime<T>(task: () => Promise<T>): Promise<T> {
    let dropped = false;
    const result = last.then(() => {
      if (dropped) throw new Error('Dropped before it began.');
      return task();
    });
    last = result.catch(() => undefined);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        dropped = true;
        reject(new Error('Screen Time did not answer.'));
      }, STEP_LIMIT_MS);
    });
    try {
      return await Promise.race([result, late]);
    } finally {
      clearTimeout(timer);
    }
  }

  // Once the calls asked so far are over.
  return { inTime, whole: () => last };
}

async function settled<T>(task: () => Promise<T>): Promise<Result<T, ScreenTimeFailure>> {
  try {
    return ok(await task());
  } catch (error) {
    return err(failureOf(error));
  }
}

function failureOf(error: unknown): ScreenTimeFailure {
  const code = isFields(error) ? error.code : undefined;
  return SCREEN_TIME_FAILURES.find((failure) => failure === code) ?? 'unavailable';
}

function readState(value: unknown): ScreenTimeState | null {
  if (!isFields(value)) return null;
  const policy = SCREEN_TIME_POLICIES.find((known) => known === value.policy);
  return policy === undefined
    ? null
    : { authorization: readAuthorization(value.authorization), policy };
}

function readBlocks(value: unknown): BlocksState | null {
  const items = readBlockedItems(value);
  if (items === null || !isFields(value)) return null;
  return { authorization: readAuthorization(value.authorization), items };
}

function readAuthorization(value: unknown): ScreenTimeAuthorization {
  return SCREEN_TIME_AUTHORIZATIONS.find((known) => known === value) ?? 'unknown';
}

function isFields(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
