import type { Storage } from '@/data/open-storage';
import { localDayNumber, type UtcOffsetAt } from '@/domain/local-time';
import {
  allRemindersOff,
  anyReminderOn,
  planReminders,
  type ReminderKind,
} from '@/domain/reminders';
import type { Timestamp } from '@/domain/time';
import { routeOf } from '@/features/reminders/notification-route';
import type {
  NotificationLabels,
  Notifier,
  ScheduledNotification,
} from '@/features/reminders/notifier-types';

// Enough days of check-ins for the spacing, which pauses a week after the last one.
const CHECK_IN_DAYS = 14;

export type ReminderSyncDeps = {
  readonly storage: Pick<
    Storage,
    'reminders' | 'profile' | 'checkIns' | 'journey' | 'ranks' | 'lapses'
  >;
  readonly notifier: Pick<Notifier, 'getPermission' | 'describe' | 'replace'>;
  readonly now: Timestamp;
  readonly offsetAt: UtcOffsetAt;
  readonly labels: NotificationLabels;
  readonly bodyOf: (kind: ReminderKind) => string;
  // True while everything is being erased: a plan made from data read before must not land.
  readonly paused: () => boolean;
};

export type ReminderSyncOutcome =
  | 'planned'
  | 'off'
  | 'unanswered'
  | 'not-allowed'
  | 'storage-failed'
  | 'notifier-failed'
  | 'paused';

// Plans every reminder again from now. When storage cannot be read, the reminders already
// planned stay as they are rather than being lost. Once notifications are no longer allowed,
// every reminder is stored as off, so allowing them again never turns one back on unasked.
//
// 'unanswered' changes nothing, and the caller asks. Either this phone was never asked though a
// reminder is on, as once a backup made on another one was restored, or flust asked and has no answer
// yet: Android counts the question as asked, and so as refused, as soon as the prompt opens.
//
// A notifier that fails, which can leave part of a plan, is reported: every sync plans everything
// again, so the next one repairs it.
export async function syncReminders(deps: ReminderSyncDeps): Promise<ReminderSyncOutcome> {
  try {
    return await plan(deps);
  } catch {
    return 'notifier-failed';
  }
}

async function plan(deps: ReminderSyncDeps): Promise<ReminderSyncOutcome> {
  const { storage, notifier, now, offsetAt, paused } = deps;
  const settings = await storage.reminders.load();
  if (!settings.ok) return 'storage-failed';
  if (!anyReminderOn(settings.value)) {
    if (paused()) return 'paused';
    await notifier.replace([]);
    return 'off';
  }
  // Read on both sides of the permission, since the prompt can open or be answered in between.
  const openBefore = await storage.reminders.loadPromptOpen();
  const permission = await notifier.getPermission();
  if (!openBefore.ok) return 'storage-failed';
  if (!permission.granted) {
    const openAfter = await storage.reminders.loadPromptOpen();
    if (!openAfter.ok) return 'storage-failed';
    if (paused()) return 'paused';
    if (permission.neverAsked || openBefore.value || openAfter.value) return 'unanswered';
    await notifier.replace([]);
    const saved = await storage.reminders.save(allRemindersOff(settings.value));
    return saved.ok ? 'not-allowed' : 'storage-failed';
  }
  // Allowed in the settings, or just before flust was killed: a later refusal is one.
  if (openBefore.value) await storage.reminders.savePromptOpen(false);
  const today = localDayNumber(now, offsetAt);
  const [journey, unlockedRanks, announcedSeal, latestLapse, profile, checkIns] = await Promise.all(
    [
      storage.journey.load(),
      storage.ranks.loadUnlocked(),
      storage.ranks.loadAnnouncedSeal(),
      storage.lapses.latest(),
      storage.profile.load(),
      storage.checkIns.since(today - CHECK_IN_DAYS),
    ],
  );
  if (
    !journey.ok ||
    !unlockedRanks.ok ||
    !announcedSeal.ok ||
    !latestLapse.ok ||
    !profile.ok ||
    !checkIns.ok
  ) {
    return 'storage-failed';
  }
  const planned = planReminders(
    {
      settings: settings.value,
      riskMoments: profile.value.riskMoments,
      checkInDays: checkIns.value.map((checkIn) => checkIn.day),
      journey: journey.value,
      unlockedRanks: unlockedRanks.value,
      announcedSeal: announcedSeal.value,
      latestLapse: latestLapse.value,
    },
    now,
    offsetAt,
  );
  const notifications: ScheduledNotification[] = planned.map((reminder, index) => ({
    id: index + 1,
    body: deps.bodyOf(reminder.kind),
    route: routeOf(reminder.kind),
    local: reminder.local,
    floating: reminder.floating,
    at: reminder.at,
  }));
  if (paused()) return 'paused';
  await notifier.describe(deps.labels);
  await notifier.replace(notifications);
  return 'planned';
}

export type SerialRunner = {
  run(): Promise<void>;
  // Settles once nothing runs and nothing is waiting to run.
  idle(): Promise<void>;
};

// Syncs one at a time. A request made while one runs starts one more afterwards, with the data
// as it is then, and further requests meanwhile join it.
export function createSerialRunner(task: () => Promise<unknown>): SerialRunner {
  let running: Promise<void> | null = null;
  let again = false;

  async function loop(): Promise<void> {
    do {
      again = false;
      await task().catch(() => undefined);
    } while (again);
    running = null;
  }

  return {
    run() {
      if (running !== null) {
        again = true;
        return running;
      }
      running = loop();
      return running;
    },
    idle: () => running ?? Promise.resolve(),
  };
}
