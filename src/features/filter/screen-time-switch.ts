import type { SwitchBridge } from '@/data/screen-time-bridge';
import type { WantedRepository } from '@/data/screen-time-settings';
import { screenTimeProblem, type ScreenTimeProblem } from '@/domain/screen-time';
import type { WeakenOutcome } from '@/features/filter/app-filter';
import {
  createScreenTimeKeeper,
  type ScreenTimeKeeperDeps,
  type SystemScreen,
} from '@/features/filter/screen-time-keeper';

type ScreenTimeSwitchDeps = Pick<
  ScreenTimeKeeperDeps,
  'onChange' | 'onProgress' | 'finishesTurningOff'
> & {
  bridge: SwitchBridge;
  repository: WantedRepository;
};

// 'unknown': it was turned on, but could not be read again. Its state then says so.
export type TurnOnOutcome = 'started' | 'canceled' | 'unknown' | ScreenTimeProblem;

// What is on or off as a whole on an iPhone, over the rules of screen-time-keeper.ts: the filter
// (screen-time-filter.ts) and the setting that keeps apps from being deleted
// (features/kept-apps/kept-apps.ts). Each has its own, over its own store.
export function createScreenTimeSwitch(deps: ScreenTimeSwitchDeps) {
  const { bridge, repository } = deps;
  const keeper = createScreenTimeKeeper({
    ...deps,
    read: () => bridge.read(),
    clear: () => bridge.turnOff(),
    request: () => bridge.request(),
  });

  return {
    view: keeper.view,
    progress: keeper.progress,
    check: keeper.check,
    checkAgain: keeper.checkAgain,
    start: keeper.start,
    withdraw: keeper.withdraw,
    finishTurningOff: keeper.finishTurningOff,
    // 'canceled' while another one is under way.
    async turnOn(systemScreen: SystemScreen): Promise<TurnOnOutcome> {
      if (keeper.progress() !== 'idle') return 'canceled';
      return keeper.alone(async () => {
        const access = await keeper.gainAccess(systemScreen);
        if (access === 'ended') return 'canceled';
        if (access === 'no-answer') return 'unavailable';
        let { failure } = access;
        const tried = failure === null && (await keeper.forgetTurningOff());
        if (keeper.stopped()) return 'canceled';
        if (failure === null && !tried) failure = 'unavailable';
        if (tried) {
          const applied = await bridge.turnOn();
          if (!applied.ok) failure = applied.error;
          // At once: flust closed before the next reading must find it wanted.
          else if (!keeper.stopped()) await repository.saveWanted(true);
        }
        // A failure says nothing of what is active: a filter that was there may have been put back.
        const after = await keeper.lookAndShow();
        if (after === null) return 'canceled';
        if (after.state === 'on') return 'started';
        const problem = failure === null ? null : screenTimeProblem(failure);
        // Turned on or not, such as when the answer took too long: the state says that flust cannot
        // tell, which a failure would contradict.
        const unsure = after.state === 'unknown' || (after.state === 'unconfirmed' && after.held);
        if (tried && unsure && (problem === null || problem === 'unavailable')) return 'unknown';
        return failure === null ? 'unavailable' : (problem ?? 'canceled');
      });
    },
    // Only once a request was confirmed.
    turnOff: () =>
      keeper.inTurn(async (): Promise<WeakenOutcome> => {
        const after = await keeper.turnOff();
        if (after === null) return 'unknown';
        if (after.state === 'on') return 'kept';
        // A store that reads as empty is not enough: without its access, flust may not be able to
        // read it.
        return after.state === 'off' ? 'off' : 'unknown';
      }),
  };
}
