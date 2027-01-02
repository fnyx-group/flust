import type { KeptAppsRepository } from '@/data/kept-apps-repository';
import { screenTimeBridge } from '@/data/native/screen-time-filter';
import type { SwitchBridge } from '@/data/screen-time-bridge';
import { FULL_REQUEST_MS, type Waiting } from '@/domain/filter-request';
import { isRequestOver } from '@/domain/filter-state';
import type { ScreenTimeProblem } from '@/domain/screen-time';
import { filterStatusChanged } from '@/features/filter/filter-changes';
import { createLastFailure } from '@/features/filter/filter-failures';
import { createScreenTimeSwitch } from '@/features/filter/screen-time-switch';
import { createStoredRequest } from '@/features/filter/stored-request';

// Why a request to turn it off did not go through. 'kept': it was not turned off. 'unconfirmed': it
// was, and flust cannot tell whether the iPhone has followed.
export type KeptAppsFailure = 'saveFailed' | 'kept' | 'unconfirmed';

export type KeptApps = ReturnType<typeof createKeptApps>;

// The setting that keeps apps from being deleted on an iPhone
// (docs/decisions/0077-keep-apps-on-iphone.md), by the rules of the filter: turning it on is
// immediate, and turning it off takes a request, its wait and its confirmation. Nothing of it is
// shared with the filter or with the blocked apps but the access to Screen Time. Once confirmed, a
// turning off that fails is tried again without another wait, and the request is over.
function createKeptApps(bridge: SwitchBridge, repository: KeptAppsRepository) {
  // How many screens that show it are in front.
  let screens = 0;
  const setting = createScreenTimeSwitch({
    bridge,
    repository,
    finishesTurningOff: true,
    onChange: filterStatusChanged,
    onProgress() {
      // The screen was left before the wish could be taken back.
      if (screens === 0) setting.withdraw();
      filterStatusChanged();
    },
  });
  const enabling = createLastFailure<ScreenTimeProblem>();
  const turningOff = createLastFailure<KeptAppsFailure>();
  const requests = createStoredRequest<Waiting, KeptAppsFailure>({
    repository,
    lastFailure: turningOff,
    isSame: () => true,
    async apply(confirmed) {
      const outcome = (await confirmed()) === null ? 'kept' : await setting.turnOff();
      if (outcome === 'off') return null;
      if (outcome === 'kept') return 'kept';
      // Without it, nothing was turned off: the request stays, to be confirmed again.
      const saved = await repository.loadWanted();
      return saved.ok && saved.value === 'off' ? 'unconfirmed' : 'kept';
    },
    // It goes off by itself from now on: nothing is left to cancel or to confirm.
    ends: (failure) => failure === 'unconfirmed',
  });
  return {
    setting,
    enabling,
    turningOff,
    // Left or covered, a screen takes back a wish that waits for Apple's dialog, which may never be
    // answered: the filter could not be turned on meanwhile.
    shownInFront() {
      screens += 1;
      return () => {
        screens -= 1;
        if (screens === 0) setting.withdraw();
      };
    },
    requests: {
      ...requests,
      askToTurnOff: () => requests.ask({ leftMs: FULL_REQUEST_MS }),
      // As for the filter: what shows may be from before the screen was covered, so this reads the
      // setting itself. Not over a request being saved or applied.
      dropIfOver() {
        const { request, busy } = requests.shown();
        if (request === null || busy) return;
        if (isRequestOver('filter', { available: true, screenTime: setting.view() })) {
          requests.cancel();
        }
      },
    },
  };
}

const known = new WeakMap<KeptAppsRepository, KeptApps>();

// Null on Android, where nothing of it shows. One for each database opened, as for the filter
// (features/filter/filter-native.ts).
export function keptApps(repository: KeptAppsRepository): KeptApps | null {
  const bridge = screenTimeBridge();
  if (bridge === null) return null;
  const made = known.get(repository) ?? createKeptApps(bridge.keptApps, repository);
  known.set(repository, made);
  return made;
}
