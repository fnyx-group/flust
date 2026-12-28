import {
  addNotificationResponseReceivedListener,
  cancelAllScheduledNotificationsAsync,
  clearLastNotificationResponse,
  dismissAllNotificationsAsync,
  getAllScheduledNotificationsAsync,
  getLastNotificationResponse,
  getPermissionsAsync,
  PermissionStatus,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  SchedulableTriggerInputTypes,
  setNotificationCategoryAsync,
  setNotificationHandler,
  type NotificationResponse,
} from 'expo-notifications';

import { MS_PER_MINUTE } from '@/domain/time';
import type { NotificationPermission, Notifier } from '@/features/reminders/notifier-types';
import {
  isNotificationRoute,
  type NotificationRoute,
} from '@/features/reminders/notification-route';

const CATEGORY = 'reminder';
const CHECK_MARGIN_MS = MS_PER_MINUTE;

// The person is already in the app: a reminder arriving now shows nothing.
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function routeOf(response: NotificationResponse | null): NotificationRoute | null {
  const route = response?.notification.request.content.data?.route;
  return isNotificationRoute(route) ? route : null;
}

type Answer = Awaited<ReturnType<typeof getPermissionsAsync>>;

function answerOf({ granted, canAskAgain, status }: Answer): NotificationPermission {
  return {
    granted,
    canAskAgain: !granted && canAskAgain,
    neverAsked: !granted && status === PermissionStatus.UNDETERMINED,
  };
}

export const notifier: Notifier = {
  async getPermission() {
    return answerOf(await getPermissionsAsync());
  },
  async requestPermission() {
    return answerOf(
      await requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      }),
    );
  },
  // iOS has no setting an app can use to hide previews; this text replaces the body when the
  // person has chosen to hide them.
  async describe({ previewPlaceholder }) {
    await setNotificationCategoryAsync(CATEGORY, [], { previewPlaceholder });
  },
  // A calendar trigger without a time zone floats: it keeps its wall time when the zone or the
  // clocks change. A fixed reminder keeps its instant. iOS has no way to replace the plan at
  // once: a plan left partial, by a failure or a check that does not find every notification,
  // throws, and the next sync, on the next return to the app, plans everything again. iOS lists
  // only notifications still to come, so one due within a minute is not looked for.
  async replace(notifications) {
    await cancelAllScheduledNotificationsAsync();
    for (const { id, body, route, local, floating, at } of notifications) {
      await scheduleNotificationAsync({
        identifier: String(id),
        content: { body, data: { route }, categoryIdentifier: CATEGORY, sound: 'default' },
        trigger: floating
          ? { type: SchedulableTriggerInputTypes.CALENDAR, repeats: false, ...local }
          : { type: SchedulableTriggerInputTypes.DATE, date: at },
      });
    }
    const scheduled = new Set(
      (await getAllScheduledNotificationsAsync()).map((request) => request.identifier),
    );
    // Read after the list: a reminder due by then may have fired and left it.
    const checkedAfter = Date.now() + CHECK_MARGIN_MS;
    const missing = notifications.some(
      ({ id, at }) => at > checkedAfter && !scheduled.has(String(id)),
    );
    if (missing) {
      throw new Error('Some reminders were not scheduled.');
    }
  },
  clearDelivered: () => dismissAllNotificationsAsync(),
  async takeLaunchTap() {
    const route = routeOf(getLastNotificationResponse());
    clearLastNotificationResponse();
    return route;
  },
  onTap(listener) {
    const subscription = addNotificationResponseReceivedListener((response) => {
      const route = routeOf(response);
      if (route !== null) listener(route);
    });
    return () => subscription.remove();
  },
};
