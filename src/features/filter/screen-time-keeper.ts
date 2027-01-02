import type { WantedRepository } from '@/data/screen-time-settings';
import type { ScreenTimeBridge } from '@/data/screen-time-bridge';
import { ok, type Result } from '@/domain/result';
import {
  countsAsWanted,
  isSettled,
  screenTimeProblem,
  screenTimeView,
  type ScreenTimeAuthorization,
  type ScreenTimeFailure,
  type ScreenTimeProblem,
  type ScreenTimeState,
  type ScreenTimeView,
} from '@/domain/screen-time';
import type { FilterProgress } from '@/features/filter/app-filter';

export type ScreenTimeKeeperDeps = {
  // What one of Apple's stores holds. Null when Screen Time does not answer.
  read(): Promise<ScreenTimeState | null>;
  // Empties that store.
  clear(): Promise<unknown>;
  request: ScreenTimeBridge['request'];
  repository: WantedRepository;
  // For the kept apps alone: a turning off that was confirmed is finished whenever it can be, and
  // never counts again as wanted (docs/decisions/0077-keep-apps-on-iphone.md).
  finishesTurningOff?: boolean;
  // Told each time the view may have changed.
  onChange: () => void;
  // Told each time the progress has changed, even once stopped.
  onProgress: () => void;
};

export type SystemScreen = <T>(task: () => Promise<T>) => Promise<T>;

// What a reading found. `adopts`: something in the store that the database does not want yet.
export type Found = { readonly view: ScreenTimeView; readonly adopts: boolean };

// A store that reads as inactive, or that flust cannot confirm, is read again this many times,
// this far apart, before flust says so: the authorization may settle late after a launch.
export const DOUBT_READS = 3;
export const DOUBT_STEP_MS = 1000;
// How long the access is asked for before flust says so: nothing flashes when Apple answers at once.
export const ASKING_SHOWN_MS = 1000;

// What the filter (screen-time-filter.ts), the blocked apps (features/blocks/app-blocks.ts) and the
// kept apps (features/kept-apps/kept-apps.ts) of the iPhone share. Each has a keeper of its own, over
// its own store, its own choice in the database and its own turns, so that nothing of one is ever read
// or written for the other.
//
// Apple's store says what it holds, and the database whether it should hold something, so that what
// was removed in the Settings shows as inactive.
//
// Only flust writes to its stores, and only when the person asks. So what is found there counts as
// wanted even when the database says nothing of it, as after a restore or an erase that could not
// clear it, and turning it off takes the request and its wait. Not while the access reads as denied:
// it counts once the access is back. What was turned off by a confirmed request counts again only if
// the access reads as approved. Nothing here clears a store otherwise, but for
// `finishesTurningOff`.
//
// Reading never asks for the authorization. Only `gainAccess` and `finishTurningOff` do, after a tap.
//
// Stopped, as when everything is erased, it starts no other call and reads and shows nothing more:
// an activation still waiting for the person's answer must not turn anything on for the next
// journey.
export function createScreenTimeKeeper(deps: ScreenTimeKeeperDeps) {
  const { repository } = deps;
  let view: ScreenTimeView = { state: 'checking' };
  let stopped = true;
  // Each task is whole before the next: a check between the two steps of turning off would take the
  // filter still there for one that is wanted.
  let last: Promise<unknown> = Promise.resolve();
  let progress: FilterProgress = 'idle';
  let justTurnedOff = false;
  // In this run of flust, for `finishesTurningOff`.
  let clearedAgain = false;
  let endAsking: () => void = () => undefined;
  let nextCheck: Promise<void> | null = null;
  let doubt: { left: number; timer: ReturnType<typeof setTimeout> | null } | null = null;

  function inTurn<T>(task: () => Promise<T>): Promise<T> {
    const result = last.then(task);
    last = result.catch(() => undefined);
    return result;
  }

  function setProgress(next: FilterProgress) {
    if (next === progress) return;
    progress = next;
    deps.onProgress();
  }

  // One request at a time: the tasks run in turn, so a second one would ask again after the answer
  // of the first. The callers refuse it while the progress is not idle.
  async function alone<T>(task: () => Promise<T>): Promise<T> {
    setProgress('working');
    try {
      return await inTurn(task);
    } finally {
      setProgress('idle');
    }
  }

  // Null once stopped: the database is closed, or about to be.
  async function look(): Promise<Found | null> {
    if (stopped) return null;
    let state = await deps.read();
    if (stopped) return null;
    if (state === null) return { view: { state: 'unknown' }, adopts: false };
    const stored = await repository.loadWanted();
    if (stopped) return null;
    if (deps.finishesTurningOff === true) {
      // It may have been turned off: nothing is adopted over that.
      if (!stored.ok) return { view: { state: 'unknown' }, adopts: false };
      if (stored.value === 'off') {
        state = await finish(state);
        if (stopped) return null;
        if (state === null) return { view: { state: 'unknown' }, adopts: false };
        if (isStuck(state)) {
          return { view: { state: 'off', held: true, stuck: true }, adopts: false };
        }
      }
    }
    if (isSettled(state.authorization)) justTurnedOff = false;
    // Without the choice, only an approved access shows that the filter is on.
    const saved = stored.ok ? stored.value : 'off';
    const wanted = countsAsWanted(state, saved);
    if (!wanted && !stored.ok) return { view: { state: 'unknown' }, adopts: false };
    return {
      view: screenTimeView(state, saved, justTurnedOff),
      adopts: wanted && saved !== 'on',
    };
  }

  // What the person has confirmed needs nothing more from them. Once in each run whatever the store
  // reads, since developers report a setting that stays although it reads as gone. That one counts
  // only with the access, without which the store may not follow.
  async function finish(state: ScreenTimeState): Promise<ScreenTimeState | null> {
    if (clearedAgain && !isStuck(state)) return state;
    clearedAgain = state.authorization === 'approved';
    await deps.clear();
    return stopped ? null : deps.read();
  }

  // Apple may apply the filter after flust has given up on it, or was closed. Were it still saved
  // as turned off, it could then be cleared with no wait. False when that cannot be ruled out.
  async function forgetTurningOff(): Promise<boolean> {
    const stored = await repository.loadWanted();
    if (stopped || !stored.ok) return false;
    if (stored.value !== 'off') return true;
    const forgotten = (await repository.clearWanted()).ok;
    if (forgotten) justTurnedOff = false;
    return forgotten;
  }

  // The system's dialog, then the access as it settles: the status may be late after an answer too.
  // Null once stopped, and as soon as the person takes the wish back. Apple's request cannot be
  // cancelled: it goes on without this task, whose turn ends, and a new wish shares its answer
  // (data/screen-time-bridge.ts).
  async function ask(
    systemScreen: SystemScreen,
  ): Promise<Result<ScreenTimeAuthorization, ScreenTimeFailure> | null> {
    const long = setTimeout(() => setProgress('waiting'), ASKING_SHOWN_MS);
    let takenBack = false;
    const withdrawn = new Promise<null>((resolve) => {
      endAsking = () => {
        takenBack = true;
        resolve(null);
      };
    });
    const asked = systemScreen(() => deps.request());
    let answer = await Promise.race([asked, withdrawn]).finally(() => clearTimeout(long));
    // The answer may win the race just before the wish is taken back.
    if (takenBack || answer === null) return null;
    setProgress('working');
    for (let left = DOUBT_READS; left > 0; left -= 1) {
      if (stopped || !answer.ok || isSettled(answer.value)) break;
      await new Promise((resolve) => setTimeout(resolve, DOUBT_STEP_MS));
      if (stopped) break;
      const state = await deps.read();
      if (state !== null) answer = ok(state.authorization);
    }
    return stopped ? null : answer;
  }

  // For something the person has just asked for, in a turn of its own. 'ended': stopped, or taken
  // back. 'no-answer': Screen Time does not answer, which the view then says.
  //
  // `unlessApproved` asks nothing when the access reads as approved, for a wish that has to go on with
  // no network. Otherwise it is asked for even then: the system shows nothing, and the status can be
  // late after a removal in the Settings.
  async function gainAccess(
    systemScreen: SystemScreen,
    { unlessApproved = false } = {},
  ): Promise<{ readonly failure: ScreenTimeFailure | null } | 'ended' | 'no-answer'> {
    if (stopped) return 'ended';
    // The request has no limit, so it is made only once Screen Time answers.
    const state = await deps.read();
    if (stopped) return 'ended';
    if (state === null) {
      show({ state: 'unknown' });
      return 'no-answer';
    }
    if (unlessApproved && state.authorization === 'approved') return { failure: null };
    const asked = await ask(systemScreen);
    if (asked === null) return 'ended';
    if (!asked.ok) return { failure: asked.error };
    if (asked.value === 'approved') return { failure: null };
    // Only 'denied' says that the access is missing: the status may not have settled yet.
    return { failure: asked.value === 'denied' ? 'not-authorized' : 'unavailable' };
  }

  // The filter becomes wanted only with what is shown: at a launch the access reads as not
  // determined first, even when it turns out to be denied. A save that fails is made again by the
  // next check. False once stopped.
  async function showFound({ view: next, adopts }: Found): Promise<boolean> {
    if (adopts) await repository.saveWanted(true);
    if (stopped) return false;
    show(next);
    return true;
  }

  function show(next: ScreenTimeView) {
    endDoubt();
    view = next;
    deps.onChange();
  }

  function endDoubt() {
    if (doubt?.timer != null) clearTimeout(doubt.timer);
    doubt = null;
  }

  // What was shown stays until the bad news is sure.
  async function judge(found: Found) {
    // An answer missing during the readings takes nothing back of what the others said.
    const missed = doubt !== null && found.view.state === 'unknown';
    if ((!missed && !isDoubtful(found.view, view)) || doubt?.left === 0) {
      await showFound(found);
      return;
    }
    doubt ??= { left: DOUBT_READS, timer: null };
    const current = doubt;
    current.timer ??= setTimeout(() => {
      current.timer = null;
      current.left -= 1;
      check();
    }, DOUBT_STEP_MS);
  }

  function check() {
    if (stopped || nextCheck !== null) return;
    nextCheck = inTurn(async () => {
      nextCheck = null;
      const found = await look();
      if (found !== null) await judge(found);
    });
  }

  // Reads again after a change, and shows it. The view, or null once stopped.
  async function lookAndShow(): Promise<ScreenTimeView | null> {
    const found = await look();
    return found !== null && (await showFound(found)) ? found.view : null;
  }

  return {
    view: () => view,
    progress: () => progress,
    stopped: () => stopped,
    inTurn,
    alone,
    gainAccess,
    forgetTurningOff,
    lookAndShow,
    check,
    checkAgain() {
      if (stopped) return;
      show({ state: 'checking' });
      check();
    },
    start() {
      stopped = false;
      check();
      return () => {
        stopped = true;
        endDoubt();
      };
    },
    withdraw() {
      if (progress === 'waiting') endAsking();
      return progress !== 'working';
    },
    // Empties the store, in a turn of its own, once the person has waited and confirmed.
    //
    // The database first: flust killed in between finds the filter still there, and the request
    // with it. The other way round, it would show a filter turned off on purpose as inactive.
    async turnOff(): Promise<ScreenTimeView | null> {
      if (stopped) return null;
      const saved = await repository.saveWanted(false);
      if (stopped) return null;
      if (saved.ok) {
        justTurnedOff = true;
        await deps.clear();
      }
      return lookAndShow();
    },
    async finishTurningOff(systemScreen: SystemScreen): Promise<ScreenTimeProblem | null> {
      if (stopped || progress !== 'idle' || !isLeft(view)) return null;
      show({ state: 'checking' });
      return alone(async () => {
        let problem: ScreenTimeProblem | null = null;
        // Read again: a check that ran meanwhile may have found the filter on, and it then takes
        // the wait.
        const saved = stopped ? null : await repository.loadWanted();
        const confirmed = saved?.ok === true && saved.value === 'off';
        if (!stopped && confirmed && (await deps.read()) !== null && !stopped) {
          const asked = await ask(systemScreen);
          if (asked?.ok === true && asked.value === 'approved') await deps.clear();
          if (asked?.ok === false) problem = screenTimeProblem(asked.error);
        }
        await lookAndShow();
        // The state says the rest.
        return problem === 'unavailable' || problem === 'not-authorized' ? null : problem;
      });
    },
  };
}

// Turned off by a confirmed request, and still in the store or maybe so.
function isLeft(view: ScreenTimeView): boolean {
  return view.state === 'unconfirmed-off' || (view.state === 'off' && view.held === true);
}

// Still in the store with the access given.
function isStuck({ authorization, policy }: ScreenTimeState): boolean {
  return authorization === 'approved' && policy !== 'none';
}

// An answer that may only be early, or missing this once.
function isDoubtful(next: ScreenTimeView, shown: ScreenTimeView): boolean {
  if (
    next.state === 'inactive' ||
    next.state === 'unconfirmed' ||
    next.state === 'unconfirmed-off'
  ) {
    return shown.state !== next.state;
  }
  return next.state === 'unknown' && shown.state !== 'unknown' && shown.state !== 'checking';
}
