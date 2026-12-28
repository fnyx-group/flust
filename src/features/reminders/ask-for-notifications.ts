import type { Storage } from '@/data/open-storage';
import type { LockApi } from '@/features/lock/lock-context';
import { notifier } from '@/features/reminders/notifier';
import type { NotificationPermission } from '@/features/reminders/notifier-types';
import { requestReminderSync } from '@/features/reminders/sync-requests';

// The storages from which the prompt was opened since they were opened, so once for each launch.
const asked = new WeakSet<Storage['reminders']>();

export function askedSinceLaunch(storage: Pick<Storage, 'reminders'>): boolean {
  return asked.has(storage.reminders);
}

// The only place that opens the system's prompt for notifications. Android counts the question as
// asked, and so as refused, as soon as the prompt opens. That it waits for an answer is therefore
// stored first: without it, a sync or a launch meanwhile would turn reminders off. If that cannot be
// stored, nothing is asked and it gives null. A request that fails has no answer either, and leaves
// it stored.
export async function askForNotifications(
  storage: Pick<Storage, 'reminders'>,
  lock: Pick<LockApi, 'withSystemScreen'>,
): Promise<NotificationPermission | null> {
  asked.add(storage.reminders);
  if (!(await storage.reminders.savePromptOpen(true)).ok) return null;
  const permission = await lock.withSystemScreen(() => notifier.requestPermission());
  await storage.reminders.savePromptOpen(false);
  // A sync that ran meanwhile may have left everything as it was.
  requestReminderSync();
  return permission;
}
