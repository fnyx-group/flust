import { useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Protection } from '@/domain/onboarding';
import { DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders';
import { lockToggleHint, lockToggleLabel } from '@/features/lock/labels';
import { authenticate } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
import { askForNotifications } from '@/features/reminders/ask-for-notifications';
import { formatReminderTime } from '@/features/reminders/labels';
import { notifier } from '@/features/reminders/notifier';
import { deviceCalendar } from '@/features/shared/device-time';
import { useStorage } from '@/features/storage/storage-context';
import { RowGroup } from '@/ui/row-group';
import { SectionLabel } from '@/ui/section-label';
import { SwitchRow } from '@/ui/switch-row';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type ProtectionCardProps = {
  protection: Protection;
  // Only what changes: the other one may have changed since this was drawn.
  onChange: (change: Partial<Protection>) => void;
  disabled: boolean;
  // Runs what asks the system, unless something is under way already.
  onAsk: (task: () => Promise<void>) => void;
};

type Notice = 'lock-not-confirmed' | 'denied' | 'save-failed' | null;

const NOTICES = {
  'lock-not-confirmed': 'onboarding.start.protection.lockNotConfirmed',
  denied: 'reminders.denied',
  'save-failed': 'reminders.saveFailed',
} as const;

// Both start off. Each asks the device when turned on, so what is chosen here is known to work:
// the lock is confirmed once, and the reminder only stays on once notifications are allowed.
export function ProtectionCard({ protection, onChange, disabled, onAsk }: ProtectionCardProps) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const lock = useLock();
  const storage = useStorage();
  const [notice, setNotice] = useState<Notice>(null);
  const [{ hour12 }] = useState(deviceCalendar);

  const unavailable = t('onboarding.start.protection.lockUnavailable');

  function show(next: Notice) {
    setNotice(next);
    if (next !== null && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t(NOTICES[next]));
    }
  }

  // Turning one off asks nothing. A question that fails leaves the switch off, and says so.
  function toggle(on: boolean, off: Partial<Protection>, ask: () => Promise<void>) {
    show(null);
    if (on) onAsk(() => ask().catch(() => show('save-failed')));
    else onChange(off);
  }

  async function askForLock() {
    const security = await lock.refreshSecurity();
    // The sentence under the switch says it, and may have just come there.
    if (security.kind === 'none') {
      return AccessibilityInfo.announceForAccessibility(unavailable);
    }
    const outcome = await lock.withSystemScreen(() =>
      authenticate({ prompt: t('lock.prompt'), cancel: t('lock.cancel') }),
    );
    if (outcome === 'success') onChange({ lock: true });
    else show('lock-not-confirmed');
  }

  async function askForCheckIn() {
    const current = await notifier.getPermission();
    const permission =
      current.granted || !current.canAskAgain ? current : await askForNotifications(storage, lock);
    if (permission === null) return show('save-failed');
    if (permission.granted) onChange({ checkInReminder: true });
    else show('denied');
  }

  const time = formatReminderTime(i18n.language, DEFAULT_REMINDER_SETTINGS.checkIn.minute, hour12);
  return (
    <View style={styles.section}>
      <SectionLabel>{t('onboarding.start.protection.label')}</SectionLabel>
      <RowGroup>
        <SwitchRow
          title={lockToggleLabel(t, lock.security, Platform.OS)}
          subtitle={lock.security.kind === 'none' ? unavailable : lockToggleHint(t, lock.security)}
          value={protection.lock}
          disabled={disabled}
          onChange={(on) => toggle(on, { lock: false }, askForLock)}
        />
        <SwitchRow
          title={t('reminders.checkIn.title')}
          subtitle={t('onboarding.start.protection.checkInSubtitle', { time })}
          value={protection.checkInReminder}
          disabled={disabled}
          onChange={(on) => toggle(on, { checkInReminder: false }, askForCheckIn)}
        />
      </RowGroup>
      {notice !== null && (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
          {t(NOTICES[notice])}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  section: {
    gap: spacing.m,
  },
  notice: {
    ...typography.body,
    color: colors.text,
  },
}));
