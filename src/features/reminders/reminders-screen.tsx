import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Linking, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { localDayNumber } from '@/domain/local-time';
import type { RiskMomentId } from '@/domain/presets';
import {
  allRemindersOff,
  DEFAULT_REMINDER_SETTINGS,
  hasTimedRiskMoment,
  movedTo,
  setCheckInReminder,
  type MinuteOfDay,
  type ReminderSettings,
} from '@/domain/reminders';
import { useLock } from '@/features/lock/lock-context';
import { useFocusEffect } from '@/features/navigation/use-focus-effect';
import { useGoBack } from '@/features/navigation/use-go-back';
import { askForNotifications } from '@/features/reminders/ask-for-notifications';
import { formatReminderTime, harderHoursSubtitle } from '@/features/reminders/labels';
import { NotificationPreview } from '@/features/reminders/notification-preview';
import { notifier } from '@/features/reminders/notifier';
import type { NotificationPermission } from '@/features/reminders/notifier-types';
import { requestReminderSync } from '@/features/reminders/sync-requests';
import { TimeWheelSheet } from '@/features/reminders/time-wheel-sheet';
import { deviceCalendar, deviceOffsetAt } from '@/features/shared/device-time';
import { useStorage } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { LeaveIcon } from '@/ui/icons';
import { Pressable } from '@/ui/pressable';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SwitchRow } from '@/ui/switch-row';
import { TextRow } from '@/ui/text-row';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type Loaded = {
  settings: ReminderSettings;
  // Null when they could not be read.
  riskMoments: readonly RiskMomentId[] | null;
};

type Change = (from: ReminderSettings) => ReminderSettings;
type HarderHours = NonNullable<ReminderSettings['harderHours']>;

const changeHarderHours =
  (change: (from: HarderHours) => Partial<HarderHours>): Change =>
  (from) => ({
    ...from,
    harderHours:
      from.harderHours === null ? null : { ...from.harderHours, ...change(from.harderHours) },
  });

// The reminders whose time can be changed.
type TimedReminder = 'checkIn' | 'harderHours';

// Every reminder is off until it is turned on here. The permission is asked only then, and a
// refusal leaves the reminder off with a way to the system settings. Without the permission,
// every reminder is off, as the sync stores them, so turning one on never brings back the others.
export function RemindersScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const storage = useStorage();
  const lock = useLock();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | null>(null);
  // What the next change starts from. Several can be made before the first one is asked for, saved
  // and drawn: each waits for the save before it, and starts from what is stored then.
  const latest = useRef({ settings: DEFAULT_REMINDER_SETTINGS, granted: false });
  const saves = useRef<Promise<void>>(Promise.resolve());
  const asking = useRef<Promise<boolean> | null>(null);
  const [notice, setNotice] = useState<'save-failed' | 'load-failed' | null>(null);
  const [editing, setEditing] = useState<TimedReminder | null>(null);
  const [{ hour12 }] = useState(deviceCalendar);

  const readPermission = useCallback(() => {
    void notifier.getPermission().then((read) => {
      latest.current.granted = read.granted;
      setPermission(read);
    });
  }, []);

  const load = useCallback(() => {
    let active = true;
    void Promise.all([storage.reminders.load(), storage.profile.load()]).then(
      ([settings, profile]) => {
        if (!active) return;
        if (!settings.ok) {
          setNotice('load-failed');
          // On both platforms: a live region on a line that has just appeared is not read reliably.
          AccessibilityInfo.announceForAccessibility(t('reminders.loadFailed'));
          return;
        }
        setNotice((shown) => (shown === 'load-failed' ? null : shown));
        latest.current.settings = settings.value;
        setLoaded({
          settings: settings.value,
          riskMoments: profile.ok ? profile.value.riskMoments : null,
        });
      },
    );
    return () => {
      active = false;
    };
  }, [storage, t]);

  useFocusEffect(
    useCallback(() => {
      readPermission();
      return load();
    }, [readPermission, load]),
  );

  // Coming back from the system settings, the permission may have changed.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') readPermission();
    });
    return () => subscription.remove();
  }, [readPermission]);

  if (loaded === null) {
    return (
      <Screen bottomInset>
        <Header />
        {notice === 'load-failed' && (
          <View style={styles.unread}>
            <Text accessibilityRole="alert" style={styles.notice}>
              {t('reminders.loadFailed')}
            </Text>
            <Button
              variant="secondary"
              label={t('reminders.retry')}
              onPress={() => {
                setNotice(null);
                load();
              }}
            />
          </View>
        )}
      </Screen>
    );
  }

  const granted = permission?.granted === true;
  const riskMoments = loaded.riskMoments;
  const settings = granted ? loaded.settings : allRemindersOff(loaded.settings);
  // Before the system has ever asked, nothing is blocked: turning one on asks.
  const denied = permission !== null && !granted && !permission.neverAsked;
  const timedMoments = riskMoments !== null && hasTimedRiskMoment(riskMoments);

  function saySaveFailed() {
    setNotice('save-failed');
    if (Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibility(t('reminders.saveFailed'));
  }

  function put(next: ReminderSettings) {
    latest.current.settings = next;
    setLoaded((shown) => shown && { ...shown, settings: next });
  }

  function save(change: Change): Promise<void> {
    const store = async () => {
      const next = change(latest.current.settings);
      const saved = await storage.reminders.save(next);
      if (!saved.ok) return saySaveFailed();
      put(next);
      requestReminderSync();
    };
    saves.current = saves.current.then(store, store);
    return saves.current;
  }

  // Turning one on asks for notifications first, and stays off if they are not allowed. Another one
  // turned on meanwhile waits for the same answer.
  function allowed(): Promise<boolean> {
    if (asking.current !== null) return asking.current;
    if (latest.current.granted) return Promise.resolve(true);
    asking.current = ask().finally(() => {
      asking.current = null;
    });
    return asking.current;
  }

  async function ask(): Promise<boolean> {
    const asked =
      permission?.canAskAgain === false ? permission : await askForNotifications(storage, lock);
    if (asked === null) {
      saySaveFailed();
      return false;
    }
    latest.current.granted = asked.granted;
    if (asked.granted) put(allRemindersOff(latest.current.settings));
    setPermission(asked);
    return asked.granted;
  }

  async function toggle(on: boolean, change: Change) {
    setNotice(null);
    if (on && !(await allowed())) return;
    await save(change);
  }

  const { harderHours } = settings;

  function saveTime(reminder: TimedReminder, minute: MinuteOfDay) {
    setNotice(null);
    if (reminder === 'checkIn') {
      return save((from) => ({ ...from, checkIn: { ...from.checkIn, minute } }));
    }
    return save(changeHarderHours((from) => movedTo(from, minute)));
  }

  function timeChip(reminder: TimedReminder, minute: MinuteOfDay) {
    const time = formatReminderTime(i18n.language, minute, hour12);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('reminders.time', { title: t(`reminders.${reminder}.title`), time })}
        accessibilityHint={t('reminders.timeHint')}
        onPress={() => setEditing(reminder)}
        style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
      >
        <Text style={styles.chipText}>{time}</Text>
      </Pressable>
    );
  }

  return (
    <Screen bottomInset>
      <Header />
      <ScrollView contentContainerStyle={styles.content}>
        <RowGroup>
          <SwitchRow
            title={t('reminders.checkIn.title')}
            accessory={settings.checkIn.on && timeChip('checkIn', settings.checkIn.minute)}
            value={settings.checkIn.on}
            onChange={(on) =>
              void toggle(on, (from) =>
                setCheckInReminder(from, on, localDayNumber(Date.now(), deviceOffsetAt)),
              )
            }
          />
          <SwitchRow
            title={t('reminders.riskHours.title')}
            subtitle={t('reminders.riskHours.subtitle')}
            value={settings.riskHours}
            disabled={!timedMoments && !settings.riskHours}
            onChange={(on) => void toggle(on, (from) => ({ ...from, riskHours: on }))}
          />
          {harderHours !== null && (
            <SwitchRow
              title={t('reminders.harderHours.title')}
              subtitle={harderHoursSubtitle(t, i18n.language, harderHours)}
              accessory={harderHours.on && timeChip('harderHours', harderHours.minute)}
              value={harderHours.on}
              onChange={(on) =>
                void toggle(
                  on,
                  changeHarderHours(() => ({ on })),
                )
              }
            />
          )}
          <SwitchRow
            title={t('reminders.ranks.title')}
            value={settings.ranks}
            onChange={(on) => void toggle(on, (from) => ({ ...from, ranks: on }))}
          />
        </RowGroup>
        {!timedMoments && (
          <Text style={styles.hint}>
            {t(riskMoments === null ? 'profile.loadFailed' : 'reminders.riskHours.unavailable')}
          </Text>
        )}
        {notice === 'save-failed' && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
            {t('reminders.saveFailed')}
          </Text>
        )}
        {denied && (
          <View style={styles.denied}>
            <RowGroup>
              <TextRow announced>{t('reminders.denied')}</TextRow>
            </RowGroup>
            <Button
              variant="secondary"
              icon={LeaveIcon}
              label={t('reminders.openSettings')}
              onPress={() => void Linking.openSettings().catch(() => undefined)}
            />
          </View>
        )}
        <NotificationPreview text={t('reminders.notifications.check-in')} />
      </ScrollView>
      {editing !== null && (
        <TimeWheelSheet
          title={t(`reminders.${editing}.title`)}
          minute={(editing === 'checkIn' ? settings.checkIn : harderHours)?.minute ?? 0}
          language={i18n.language}
          hour12={hour12}
          labels={{
            hours: t('reminders.sheet.hours'),
            minutes: t('reminders.sheet.minutes'),
            period: t('reminders.sheet.period'),
            save: t('reminders.sheet.save'),
            cancel: t('reminders.sheet.cancel'),
          }}
          onSave={(minute) => {
            setEditing(null);
            void saveTime(editing, minute);
          }}
          onCancel={() => setEditing(null)}
        />
      )}
    </Screen>
  );
}

function Header() {
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  return (
    <BackHeader backLabel={t('reminders.back')} title={t('reminders.title')} onBack={goBack} />
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.l,
  },
  chip: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.l,
    // Keeps the time off the edges when large text makes the chip grow.
    paddingVertical: spacing.xs,
    borderRadius: radii.timeChip,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  chipText: {
    ...typography.timeChip,
    color: colors.text,
  },
  hint: {
    ...typography.body,
    color: colors.textSecondary,
  },
  notice: {
    ...typography.body,
    color: colors.text,
  },
  unread: {
    gap: spacing.l,
  },
  denied: {
    gap: spacing.l,
  },
}));
