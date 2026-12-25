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

// modules/flust-filter on iOS (docs/decisions/0057-ios-content-filter.md).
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
};

export type ScreenTimeBridge = {
  // Null when Screen Time does not answer, or answers something unexpected.
  read(): Promise<ScreenTimeState | null>;
  request(): Promise<Result<ScreenTimeAuthorization, ScreenTimeFailure>>;
  turnOn(): Promise<Result<void, ScreenTimeFailure>>;
  turnOff(): Promise<Result<void, ScreenTimeFailure>>;
};

// One call at a time, in the order they are asked, and none rejects. A call that takes too long is
// given up, so that no screen waits for it for good. If it has not begun by then it never does, so
// a clear asked for by an erase cannot turn off, much later, a filter turned on since.
//
// The request has no limit, since the person answers it. It waits for the calls asked before it, and
// none waits for it: an erase clears the store even if the answer never comes. One asked for
// meanwhile, as by the journey that follows that erase or after a wish taken back, takes the same
// answer. In turn, it would open a dialog again after the first answer, even for a journey erased
// since.
export function createScreenTimeBridge(native: NativeScreenTime): ScreenTimeBridge {
  let last: Promise<unknown> = Promise.resolve();
  let asking: ReturnType<ScreenTimeBridge['request']> | null = null;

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

  return {
    async read() {
      try {
        return readState(await inTime(() => native.getState()));
      } catch {
        return null;
      }
    },
    request() {
      asking ??= settled(async () => {
        await last;
        return readAuthorization(await native.requestAuthorization());
      }).finally(() => {
        asking = null;
      });
      return asking;
    },
    turnOn: () => settled(() => inTime(() => native.turnOn())),
    turnOff: () => settled(() => inTime(() => native.turnOff())),
  };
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

function readAuthorization(value: unknown): ScreenTimeAuthorization {
  return SCREEN_TIME_AUTHORIZATIONS.find((known) => known === value) ?? 'unknown';
}

function isFields(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
