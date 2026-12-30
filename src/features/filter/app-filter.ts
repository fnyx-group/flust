import type { FilterRequestKind } from '@/domain/filter-request';
import type { AppFilterStatus } from '@/domain/filter-state';
import type { ScreenTimeProblem } from '@/domain/screen-time';
import { applyWeakening, enableFilter } from '@/features/filter/filter-actions';
import type { FilterBridge } from '@/features/filter/filter-bridge';
import type { SystemScreen } from '@/features/filter/screen-time-keeper';

export type EnableProblem = 'refused' | 'failed' | ScreenTimeProblem;

// 'unknown': the filter was turned on, but could not be read again. Its state then says so.
export type AppEnableOutcome =
  'started' | 'needs-disclosure' | 'canceled' | 'unknown' | EnableProblem;

// 'kept': the filter is still on. 'unknown': nothing says that it is off.
export type WeakenOutcome = 'off' | 'kept' | 'unknown';

export type EnableOptions = {
  // Kept from the Android status, null when it does not tell, and ignored on iOS.
  readonly youtubeStrict: boolean | null;
  // Whether the person has just read what turning the filter on does. Nothing starts without it
  // where the platform needs it said.
  readonly disclosed: boolean;
  // Runs a dialog of the system that hides flust, so that the app lock does not take it for a
  // departure.
  readonly systemScreen: SystemScreen;
};

// Where a turning on, or the end of a turning off, stands. 'waiting': the access was asked for a
// moment ago, with no answer yet.
export type FilterProgress = 'idle' | 'working' | 'waiting';

// The filter of the platform, for the screens that both share.
export type AppFilter = {
  // What is known now, without waiting.
  status(): AppFilterStatus;
  // Held here and not in the screen that asked: it may be left and opened again before the answer.
  // The screens hear of a change through filterStatusChanged. Android's is always 'idle'.
  progress(): FilterProgress;
  // Reads the filter again where the system answers later. The screens hear of a change through
  // filterStatusChanged.
  check(): void;
  // The same, asked by the person, who sees that it is under way.
  checkAgain(): void;
  // Watches the filter until the function returned is called.
  start(): () => void;
  // 'canceled' while another one is under way.
  enable(options: EnableOptions): Promise<AppEnableOutcome>;
  // The person no longer wants what they asked for, while it waits for the system's answer. Nothing
  // is applied when that answer comes, whatever it is. False, and the wish stays, during the first
  // second, before flust says that it waits, and once the answer has come and is being applied: the
  // filter then says how it ended. Android has nothing to take back.
  withdraw(): boolean;
  // Applies a confirmed request.
  weaken(kind: FilterRequestKind): Promise<WeakenOutcome>;
  // For a request that was confirmed and that flust could not confirm it applied: asks for the
  // access, then turns the filter off. It never turns it on. Gives what the person can do about a
  // request that failed, or null.
  finishTurningOff(systemScreen: SystemScreen): Promise<ScreenTimeProblem | null>;
};

// Android answers at once and resumes on its own (use-filter-resume.ts).
export function createVpnFilter(bridge: FilterBridge): AppFilter {
  return {
    status: () => bridge.status(),
    progress: () => 'idle',
    check: () => undefined,
    checkAgain: () => undefined,
    start: () => () => undefined,
    enable: ({ youtubeStrict, disclosed }) => enableFilter(bridge, youtubeStrict, disclosed),
    withdraw: () => true,
    weaken: async (kind) => ((await applyWeakening(bridge, kind)) ? 'off' : 'kept'),
    finishTurningOff: async () => null,
  };
}
