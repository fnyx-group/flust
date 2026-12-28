import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { recordError } from '@/features/errors/report-error';
import { useLock } from '@/features/lock/lock-context';
import { askedSinceLaunch, askForNotifications } from '@/features/reminders/ask-for-notifications';
import { notificationLabels, notificationText } from '@/features/reminders/labels';
import { notifier } from '@/features/reminders/notifier';
import { createSerialRunner, syncReminders } from '@/features/reminders/reminder-sync';
import {
  onReminderSyncIdle,
  onReminderSyncRequest,
  reminderSyncPaused,
} from '@/features/reminders/sync-requests';
import { useSession } from '@/features/session/session-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { useStorage } from '@/features/storage/storage-context';
import type { Storage } from '@/data/open-storage';
import { i18n } from '@/lib/i18n';

// Reads the language when a sync runs, so a change of language is used by the next one.
function createSync(storage: Storage, onUnanswered: () => void) {
  return createSerialRunner(async () => {
    const outcome = await syncReminders({
      storage,
      notifier,
      now: Date.now(),
      offsetAt: deviceOffsetAt,
      labels: notificationLabels(i18n.t),
      bodyOf: (kind) => notificationText(i18n.t, kind),
      paused: reminderSyncPaused,
    });
    if (outcome === 'notifier-failed') await recordError(undefined, { kind: 'notifier-failed' });
    if (outcome === 'unanswered') onUnanswered();
  });
}

// Plans reminders again whenever what they depend on changes: on launch and on each return to
// the app, since the spacing counts from today, and after a check-in, a lapse, a new rank or a
// new yearly seal.
//
// After the restore of a backup made on another phone, reminders can be on without the permission
// ever asked here. It is asked then, as soon as flust is in front and unlocked: the person has just put
// their reminders back. A refusal turns them off, as anywhere else. Until there is an answer, no sync
// takes the silence for one, and a launch after flust was killed with the prompt up asks again. Not in
// the sync itself, which an erase waits for, and which a prompt without an answer would hold.
export function useReminderSync(): void {
  const storage = useStorage();
  const { journey, latestLapse, checkIns, unlockedRanks, announcedSeal } = useSession();
  const lock = useLock();
  const [active, setActive] = useState(() => AppState.currentState === 'active');
  const [toAsk, setToAsk] = useState(false);
  const runner = useMemo(() => createSync(storage, () => setToAsk(true)), [storage]);
  const sync = runner.run;

  useEffect(() => {
    if (!toAsk || !active || lock.locked || askedSinceLaunch(storage)) return;
    // A request that fails is made again by the next launch.
    askForNotifications(storage, lock).catch(() => undefined);
  }, [toAsk, active, lock, storage]);

  useEffect(() => onReminderSyncRequest(() => void sync()), [sync]);
  useEffect(() => onReminderSyncIdle(runner.idle), [runner]);

  useEffect(() => {
    void notifier.clearDelivered();
    const subscription = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
      if (state !== 'active') return;
      void notifier.clearDelivered();
      void sync();
    });
    return () => subscription.remove();
  }, [sync]);

  useEffect(() => {
    if (journey !== null) void sync();
  }, [sync, journey, latestLapse, checkIns, unlockedRanks, announcedSeal]);
}
