import type { FilterRepository } from '@/data/filter-repository';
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
  type ScreenTimeView,
} from '@/domain/screen-time';
import type {
  AppFilter,
  EnableOptions,
  FilterProgress,
  WeakenOutcome,
} from '@/features/filter/app-filter';

type ScreenTimeFilterDeps = {
  bridge: ScreenTimeBridge;
  repository: Pick<FilterRepository, 'loadWanted' | 'saveWanted' | 'clearWanted'>;
  // Told each time the view may have changed.
  onChange: () => void;
  // Told each time the progress has changed, even once stopped.
  onProgress: () => void;
};

// What a reading found. `adopts`: a filter in the store that the database does not want yet.
type Found = { readonly view: ScreenTimeView; readonly adopts: boolean };

// A filter that reads as inactive, or that flust cannot confirm, is read again this many times,
// this far apart, before flust says so: the authorization may settle late after a launch.
export const DOUBT_READS = 3;
export const DOUBT_STEP_MS = 1000;
// How long the access is asked for before flust says so: nothing flashes when Apple answers at once.
export const ASKING_SHOWN_MS = 1000;

// The iPhone filter (docs/decisions/0057-ios-content-filter.md). Apple's store says what it holds,
// and the database whether the filter should be on, so that one removed in the Settings shows as
// inactive.
//
// Only flust writes to its store, and only when the person turns the filter on. So a filter found
// there counts as wanted even when the database says nothing of it, as after a restore or an erase
// that could not clear it, and turning it off takes the request and its wait. Not while the access
// reads as denied: it counts once the access is back. A filter turned off by a confirmed request
// counts again only if the access reads as approved. Nothing here clears a filter otherwise.
//
// Reading never asks for the authorization. Only `enable` and `finishTurningOff` do, after a tap.
//
// Stopped, as when everything is erased, it starts no other call and reads and shows nothing more:
// an activation still waiting for the person's answer must not turn the filter on for the next
// journey.
export function createScreenTimeFilter(deps: ScreenTimeFilterDeps): AppFilter {
  const { bridge, repository } = deps;
  let view: ScreenTimeView = { state: 'checking' };
  let stopped = true;
  // Each task is whole before the next: a check between the two steps of turning off would take the
  // filter still there for one that is wanted.
  let last: Promise<unknown> = Promise.resolve();
  let progress: FilterProgress = 'idle';
  let justTurnedOff = false;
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
    const state = await bridge.read();
    if (stopped) return null;
    if (state === null) return { view: { state: 'unknown' }, adopts: false };
    const stored = await repository.loadWanted();
    if (stopped) return null;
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
    systemScreen: EnableOptions['systemScreen'],
  ): Promise<Result<ScreenTimeAuthorization, ScreenTimeFailure> | null> {
    const long = setTimeout(() => setProgress('waiting'), ASKING_SHOWN_MS);
    let takenBack = false;
    const withdrawn = new Promise<null>((resolve) => {
      endAsking = () => {
        takenBack = true;
        resolve(null);
      };
    });
    const asked = systemScreen(() => bridge.request());
    let answer = await Promise.race([asked, withdrawn]).finally(() => clearTimeout(long));
    // The answer may win the race just before the wish is taken back.
    if (takenBack || answer === null) return null;
    setProgress('working');
    for (let left = DOUBT_READS; left > 0; left -= 1) {
      if (stopped || !answer.ok || isSettled(answer.value)) break;
      await new Promise((resolve) => setTimeout(resolve, DOUBT_STEP_MS));
      if (stopped) break;
      const state = await bridge.read();
      if (state !== null) answer = ok(state.authorization);
    }
    return stopped ? null : answer;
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

  return {
    status: () => ({ available: true, screenTime: view }),
    progress: () => progress,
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
    async enable({ disclosed, systemScreen }) {
      if (!disclosed) return 'needs-disclosure';
      if (progress !== 'idle') return 'canceled';
      return alone(async () => {
        if (stopped) return 'canceled';
        // The request has no limit, so it is made only once Screen Time answers.
        const answers = (await bridge.read()) !== null;
        if (stopped) return 'canceled';
        if (!answers) {
          show({ state: 'unknown' });
          return 'unavailable';
        }
        // Asked even when flust reads as authorized: the system then shows nothing, and the status
        // can be late after a removal in the Settings.
        const asked = await ask(systemScreen);
        if (asked === null) return 'canceled';
        let failure = asked.ok ? null : asked.error;
        // Only 'denied' says that the access is missing: the status may not have settled yet.
        if (asked.ok && asked.value !== 'approved') {
          failure = asked.value === 'denied' ? 'not-authorized' : 'unavailable';
        }
        const tried = failure === null && (await forgetTurningOff());
        if (stopped) return 'canceled';
        if (failure === null && !tried) failure = 'unavailable';
        if (tried) {
          const applied = await bridge.turnOn();
          if (!applied.ok) failure = applied.error;
          // At once: flust closed before the next reading must find it wanted.
          else if (!stopped) await repository.saveWanted(true);
        }
        // A failure says nothing of what is active: a filter that was there may have been put back.
        const found = await look();
        if (found === null || !(await showFound(found))) return 'canceled';
        const after = found.view;
        if (after.state === 'on') return 'started';
        const problem = failure === null ? null : screenTimeProblem(failure);
        // Turned on or not, such as when the answer took too long: the state says that flust cannot
        // tell, which a failure would contradict.
        const unsure = after.state === 'unknown' || (after.state === 'unconfirmed' && after.held);
        if (tried && unsure && (problem === null || problem === 'unavailable')) return 'unknown';
        return failure === null ? 'unavailable' : (problem ?? 'canceled');
      });
    },
    withdraw() {
      if (progress === 'waiting') endAsking();
      return progress !== 'working';
    },
    // The database first: flust killed in between finds the filter still there, and the request
    // with it. The other way round, it would show a filter turned off on purpose as inactive.
    async weaken(kind) {
      if (kind !== 'filter') return 'kept';
      return inTurn(async (): Promise<WeakenOutcome> => {
        if (stopped) return 'unknown';
        const saved = await repository.saveWanted(false);
        if (stopped) return 'unknown';
        if (saved.ok) {
          justTurnedOff = true;
          await bridge.turnOff();
        }
        const found = await look();
        if (found === null || !(await showFound(found))) return 'unknown';
        const after = found.view;
        if (after.state === 'on') return 'kept';
        // A store that reads as empty is not enough: without its access, flust may not be able to
        // read it.
        return after.state === 'off' ? 'off' : 'unknown';
      });
    },
    async finishTurningOff(systemScreen) {
      if (stopped || progress !== 'idle' || view.state !== 'unconfirmed-off') return null;
      show({ state: 'checking' });
      return alone(async () => {
        let problem: ScreenTimeProblem | null = null;
        // Read again: a check that ran meanwhile may have found the filter on, and it then takes
        // the wait.
        const saved = stopped ? null : await repository.loadWanted();
        const confirmed = saved?.ok === true && saved.value === 'off';
        if (!stopped && confirmed && (await bridge.read()) !== null && !stopped) {
          const asked = await ask(systemScreen);
          if (asked?.ok === true && asked.value === 'approved') await bridge.turnOff();
          if (asked?.ok === false) problem = screenTimeProblem(asked.error);
        }
        const found = await look();
        if (found !== null) await showFound(found);
        // The state says the rest.
        return problem === 'unavailable' || problem === 'not-authorized' ? null : problem;
      });
    },
  };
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
