import type { EraseMarker } from '@/data/erase-marker';
import type { Storage } from '@/data/open-storage';
import type { ResetStorageError } from '@/data/reset-storage';
import type { StorageService } from '@/data/storage-service';
import type { Result } from '@/domain/result';

export type EraseStep = 'erasing' | 'erase-failed' | 'erased';

type EraseFlowDeps = Pick<StorageService, 'reset'> & {
  // The stored language is erased with the rest, so the app goes back to the device language,
  // which the next launch would choose too.
  applyDeviceLanguage: () => Promise<void>;
  // Planned reminders live outside storage, with the system, so they are cancelled on their own.
  // Planning is paused first and waits for a plan being made, so none lands after the erase.
  pauseReminders: () => Promise<() => void>;
  clearReminders: () => Promise<void>;
  // The error log and the launch counter live outside storage too. They hold no personal data,
  // but erasing everything leaves nothing behind. Resolves to false when they could not go.
  eraseDiagnostics: () => Promise<boolean>;
  // Paused for the whole erase, so an error during it writes no new log after the old one goes.
  pauseDiagnostics: () => () => void;
  // Written before anything else and removed last, so that a launch after an erase cut short
  // finishes it.
  marker: EraseMarker;
  show: (step: EraseStep) => void;
};

// Every screen goes away first ("erasing"), so none reads storage while it closes. Storage is
// opened again only once everything is gone ("erased"). After a failure, part of the data may
// already be gone, so trying again erases again and never opens what is left. Safe mode, where
// storage was never opened, erases the same way. A second request while one runs is ignored.
export function createEraseFlow(deps: EraseFlowDeps) {
  let running = false;

  async function run(erase: () => Promise<Result<void, ResetStorageError>>): Promise<void> {
    if (running) return;
    running = true;
    let resumeReminders: () => void = () => undefined;
    const resumeDiagnostics = deps.pauseDiagnostics();
    try {
      deps.show('erasing');
      let erased = false;
      // Whatever throws, the screen leaves "erasing". An erase that did not finish shows the
      // failure, whose retry erases again. No step keeps the data from being erased, not even a
      // marker that cannot be written.
      const marked = await succeeds(deps.marker.write);
      try {
        const paused = await succeeds(async () => {
          resumeReminders = await deps.pauseReminders();
        });
        await succeeds(deps.clearReminders);
        const result = await erase();
        const remindersGone = await succeeds(deps.clearReminders);
        const diagnosticsGone = result.ok && (await deps.eraseDiagnostics());
        erased = paused && remindersGone && diagnosticsGone;
      } catch {
        erased = false;
      }
      // A marker that stays would erase again at the next launch, over new data, so the app does
      // not open until it is gone. One that could not be written gets a second try, since erasing
      // may have made room for it.
      if (erased) erased = await succeeds(deps.marker.remove);
      else if (!marked) await succeeds(deps.marker.write);
      if (!erased) {
        deps.show('erase-failed');
        return;
      }
      // Everything is gone by now: a language that cannot be applied stays until the next launch,
      // which reads the device language anyway.
      await deps.applyDeviceLanguage().catch(() => undefined);
      deps.show('erased');
    } finally {
      resumeReminders();
      resumeDiagnostics();
      running = false;
    }
  }

  return {
    eraseAll: (storage: Pick<Storage, 'close'>) => run(() => deps.reset(storage)),
    eraseWithoutStorage: () => run(() => deps.reset(null)),
  };
}

async function succeeds(step: () => Promise<void>): Promise<boolean> {
  try {
    await step();
    return true;
  } catch {
    return false;
  }
}

// Set when an erase finishes, read once by the welcome screen that follows, so the confirmation
// is announced after that screen has mounted and never again.
export function createErasedNotice(erased = false) {
  let pending = erased;
  return {
    mark: () => {
      pending = true;
    },
    take: (): boolean => {
      const value = pending;
      pending = false;
      return value;
    },
  };
}

export type ErasedNotice = ReturnType<typeof createErasedNotice>;
