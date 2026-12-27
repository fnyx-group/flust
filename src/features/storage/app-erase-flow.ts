import {
  eraseFilter,
  eraseMarker,
  eraseSteps,
  errorLog,
  launchGuard,
  storageService,
} from '@/data/native';
import { applyTheme } from '@/features/appearance/theme-choice';
import { DEFAULT_THEME } from '@/features/appearance/theme-preference';
import { notifier } from '@/features/reminders/notifier';
import { pauseReminderSync } from '@/features/reminders/sync-requests';
import { createEraseFlow, createEraseRuns, type EraseStep } from '@/features/storage/erase-flow';
import { i18n } from '@/lib/i18n';
import { getDeviceLanguage } from '@/lib/i18n/language';

const runs = createEraseRuns(eraseSteps);

// Whether an erase runs in this process, even one that another root began.
export function eraseRunning(): boolean {
  return runs.current !== null;
}

// Whether a step of an erase has still not settled, even though the erase itself has ended.
export function eraseUnfinished(): boolean {
  return eraseSteps.unfinished();
}

// The erase flow wired to the app's storage, reminders, iPhone filter, error log and launch
// counter, for the settings, for safe mode and for a launch that finishes an erase.
export function createAppEraseFlow(show: (step: EraseStep) => void) {
  return createEraseFlow({
    reset: (storage) => storageService.reset(storage),
    applyDefaultChoices: async () => {
      applyTheme(DEFAULT_THEME);
      await i18n.changeLanguage(getDeviceLanguage());
    },
    pauseReminders: pauseReminderSync,
    clearReminders: async () => {
      await notifier.replace([]);
      await notifier.clearDelivered();
    },
    eraseFilter,
    eraseDiagnostics: async () => {
      const cleared = await errorLog.clear();
      const counterGone = await launchGuard.finish();
      return cleared.ok && counterGone;
    },
    pauseDiagnostics: () => errorLog.pause(),
    marker: eraseMarker,
    runs,
    show,
  });
}
