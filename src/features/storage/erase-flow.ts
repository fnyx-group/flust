import type { EraseMarker } from '@/data/erase-marker';
import type { Storage } from '@/data/open-storage';
import type { StorageService } from '@/data/storage-service';
import { succeedsInTime, type EraseSteps } from '@/lib/erase-steps';

// How an erase ends when nothing of the data is left. 'filter-left': all of it is gone, but Apple's
// store could not be cleared. That locks nobody out: the app opens as new, and says so first.
export type Erased = 'erased' | 'filter-left';

export type EraseStep = 'erasing' | 'erase-failed' | Erased;

type EraseFlowDeps = Pick<StorageService, 'reset'> & {
  // The stored language and theme are erased with the rest, so the app goes back to the
  // phone's language and the default theme, which the next launch would choose too.
  applyDefaultChoices: () => Promise<void>;
  // Planned reminders live outside storage, with the system, so they are cancelled on their own.
  // Planning is paused first and waits for a plan being made, so none lands after the erase.
  pauseReminders: () => Promise<() => void>;
  clearReminders: () => Promise<void>;
  // The iPhone filter lives in Apple's store, outside storage (docs/decisions/0057-ios-content-filter.md).
  // Does nothing on Android, where the filter stays on.
  eraseFilter: () => Promise<void>;
  // The error log and the launch counter live outside storage too. They hold no personal data,
  // but erasing everything leaves nothing behind. Resolves to false when they could not go.
  eraseDiagnostics: () => Promise<boolean>;
  // Paused for the whole erase, so an error during it writes no new log after the old one goes.
  pauseDiagnostics: () => () => void;
  // Written before anything is erased and removed last, so that a launch after an erase cut short
  // finishes it.
  marker: EraseMarker;
  runs: EraseRuns;
  show: (step: EraseStep) => void;
};

type EraseEnd = Exclude<EraseStep, 'erasing'>;

// The erase that runs in this process, if any. Every flow shares it: Android can mount the app again
// while an erase runs, and two erases at once would let the older one delete new data.
export type EraseRuns = {
  current: Promise<EraseEnd> | null;
  readonly steps: EraseSteps;
};

// `steps` is the one the storage service uses too, so that nothing opens while a step still runs.
export function createEraseRuns(steps: EraseSteps): EraseRuns {
  return { current: null, steps };
}

// Every screen goes away first ("erasing"), so none reads storage while it closes. Storage is
// opened again only once everything is gone ("erased"). After a failure, part of the data may
// already be gone, so trying again erases again and never opens what is left. Safe mode, where
// storage was never opened, erases the same way. A second request in the same flow is ignored. One
// from another flow waits for the erase that runs, and shows how it ends.
export function createEraseFlow(deps: EraseFlowDeps) {
  const { runs } = deps;
  const { steps } = runs;
  let running = false;

  async function run(storage: Pick<Storage, 'close'> | null): Promise<void> {
    if (running) return;
    running = true;
    deps.show('erasing');
    const joined = runs.current;
    try {
      if (joined === null) {
        runs.current = erase(storage).finally(() => {
          runs.current = null;
        });
        await runs.current;
        return;
      }
      // The erase that runs closes its own storage only. It may end during this wait, and the app
      // may open again: only that erase is awaited, so that none begins over the new data.
      await succeedsInTime(() => storage?.close());
      deps.show(await joined);
    } finally {
      running = false;
    }
  }

  // Shows the end before anything resumes. Never rejects: every step turns a failure into false.
  async function erase(storage: Pick<Storage, 'close'> | null): Promise<EraseEnd> {
    let over = false;
    let resumeReminders: () => void = () => undefined;
    const resumeDiagnostics = deps.pauseDiagnostics();
    // Before the first wait: the screens that plan reminders are about to go, and a plan being made
    // can be waited for only while they are there.
    const pausing = steps.run(async () => {
      const resume = await deps.pauseReminders();
      if (over) resume();
      else resumeReminders = resume;
    });
    try {
      const end = await eraseSteps(storage, pausing);
      if (end !== 'erase-failed') {
        // Everything is gone by now: a language that cannot be applied stays until the next launch,
        // which reads the phone's anyway.
        await succeedsInTime(deps.applyDefaultChoices);
      }
      deps.show(end);
      return end;
    } finally {
      over = true;
      resumeReminders();
      resumeDiagnostics();
    }
  }

  // No step keeps the data from being erased, not even a marker that cannot be written.
  async function eraseSteps(
    storage: Pick<Storage, 'close'> | null,
    pausing: Promise<boolean>,
  ): Promise<EraseEnd> {
    const marked = await steps.run(deps.marker.write);
    const paused = await pausing;
    await steps.run(deps.clearReminders);
    const reset = await resets(storage);
    const remindersGone = await steps.run(deps.clearReminders);
    // Only once the data is gone: an erase that fails must not be a way to turn the filter off. It
    // is not one of `steps`, which keep the app closed: it deletes no data, and one that is late
    // ends before any other call to Apple's store (data/screen-time-bridge.ts), so it cannot turn
    // off a filter turned on since.
    const filterGone = reset && (await succeedsInTime(deps.eraseFilter));
    const diagnosticsGone = reset && (await steps.run(eraseDiagnostics));
    // A late step could still act on the data of a new start, so the app opens only once none is
    // left. A marker written late would erase that data at the next launch.
    const gone = reset && paused && remindersGone && diagnosticsGone && !steps.unfinished();
    // A marker that stays would erase again at the next launch, over new data, so the app does
    // not open until it is gone. One that could not be written gets a second try, since erasing
    // may have made room for it. It goes even when the filter is left: it stands for data to erase,
    // and there is none.
    if (gone) {
      if (!(await steps.run(deps.marker.remove))) return 'erase-failed';
      return filterGone ? 'erased' : 'filter-left';
    }
    if (!marked) await steps.run(deps.marker.write);
    return 'erase-failed';
  }

  async function resets(storage: Pick<Storage, 'close'> | null): Promise<boolean> {
    try {
      return (await deps.reset(storage)).ok;
    } catch {
      return false;
    }
  }

  async function eraseDiagnostics(): Promise<void> {
    if (!(await deps.eraseDiagnostics())) throw new Error('The error log could not be erased.');
  }

  return {
    eraseAll: (storage: Pick<Storage, 'close'>) => run(storage),
    eraseWithoutStorage: () => run(null),
  };
}

// Set when an erase finishes, read once by the welcome screen that follows, so the confirmation
// is announced after that screen has mounted and never again. `filterLeft` stays until the screen
// that says it is closed.
export function createErasedNotice(end: Erased | null = null) {
  let pending = end !== null;
  let filterLeft = end === 'filter-left';
  return {
    mark: (next: Erased) => {
      pending = true;
      filterLeft = next === 'filter-left';
    },
    pending: () => pending,
    filterLeft: () => filterLeft,
    // Its title says that the data is gone, so the welcome screen has nothing left to announce.
    filterLeftRead: () => {
      filterLeft = false;
      pending = false;
    },
    take: (): boolean => {
      const value = pending;
      pending = false;
      return value;
    },
  };
}

export type ErasedNotice = ReturnType<typeof createErasedNotice>;
