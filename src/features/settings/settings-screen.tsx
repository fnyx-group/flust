import { useRouter, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { backupNative } from '@/data/native/backup-native';
import { filterView } from '@/domain/filter-state';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '@/domain/reminders';
import { readIdentity, type Identity } from '@/features/discreet/identity';
import { identityValue } from '@/features/discreet/labels';
import { filterValue } from '@/features/filter/labels';
import { useFilterStatus } from '@/features/filter/use-filter-status';
import { lockValue } from '@/features/lock/labels';
import { useLock } from '@/features/lock/lock-context';
import { remindersValue } from '@/features/reminders/labels';
import { notifier } from '@/features/reminders/notifier';
import { requestReminderSync } from '@/features/reminders/sync-requests';
import { deviceCalendar } from '@/features/shared/device-time';
import { appVersion } from '@/features/settings/app-version';
import { chooseLanguage } from '@/features/settings/language-choice';
import { LanguageRow } from '@/features/settings/language-row';
import { planCountLabel } from '@/features/settings/labels';
import { useStorage } from '@/features/storage/storage-context';
import { i18n } from '@/lib/i18n';
import {
  getDeviceLanguage,
  languageOf,
  toPreference,
  type LanguagePreference,
} from '@/lib/i18n/language';
import { BellIcon } from '@/ui/icons/bell-icon';
import { DocumentIcon } from '@/ui/icons/document-icon';
import { HeartIcon } from '@/ui/icons/heart-icon';
import { InfoIcon } from '@/ui/icons/info-icon';
import { LockIcon } from '@/ui/icons/lock-icon';
import { NotebookIcon } from '@/ui/icons/notebook-icon';
import { SparkleIcon } from '@/ui/icons/sparkle-icon';
import { TrashIcon } from '@/ui/icons/trash-icon';
import { NavRow } from '@/ui/nav-row';
import { PrivateLine } from '@/ui/private-line';
import { ShieldIcon } from '@/ui/icons/shield-icon';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScreenTitle } from '@/ui/screen-title';
import { ScrollView } from '@/ui/scroll-view';
import { colors, spacing, typography } from '@/ui/theme';

// Only what works in this version: the filter and the backup show only where they exist, on
// Android until the iPhone filter of lot 3 and an Argon2id for iOS. The values are read again each
// time the tab comes into focus, since the screens behind the rows change them.
export function SettingsScreen() {
  const router = useRouter();
  const { t, i18n: translation } = useTranslation();
  const storage = useStorage();
  const lock = useLock();
  const [reminders, setReminders] = useState<ReminderSettings | null>(null);
  const [{ hour12 }] = useState(deviceCalendar);
  const [planCount, setPlanCount] = useState<number | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [preference, setPreference] = useState<LanguagePreference | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  // Bumped on each choice, so a read or a save started before a newer choice never lands.
  const choice = useRef(0);
  const version = appVersion();
  const { status: filterStatus } = useFilterStatus();
  const filter = filterView(filterStatus);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const started = choice.current;
      void storage.profile.loadEntries().then((result) => {
        if (active && result.ok) setPlanCount(result.value.plans.length);
      });
      // Reminders read as off while notifications are not allowed, as on their screen.
      void Promise.all([storage.reminders.load(), notifier.getPermission()]).then(
        ([result, permission]) => {
          if (!active) return;
          const settings = result.ok ? result.value : null;
          setReminders(
            settings !== null && !permission.granted ? DEFAULT_REMINDER_SETTINGS : settings,
          );
        },
      );
      void readIdentity().then((read) => {
        if (active) setIdentity(read);
      });
      void storage.settings.loadLanguage().then((result) => {
        if (active && started === choice.current) {
          setPreference(toPreference(result.ok ? result.value : null));
        }
      });
      return () => {
        active = false;
      };
    }, [storage]),
  );

  async function choose(next: LanguagePreference) {
    const current = ++choice.current;
    setSaveFailed(false);
    const outcome = await chooseLanguage(
      {
        save: (preference) => storage.settings.saveLanguage(preference),
        apply: async (preference) => {
          setPreference(preference);
          await i18n.changeLanguage(languageOf(preference, getDeviceLanguage()));
          requestReminderSync();
        },
        isLatest: () => current === choice.current,
      },
      next,
    );
    if (outcome !== 'save-failed') return;
    setSaveFailed(true);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(i18n.t('settings.languageSaveFailed'));
    }
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle>{t('tabs.settings')}</ScreenTitle>
        <RowGroup>
          <NavRow
            label={t('settings.reasonsAndPlans')}
            icon={{ icon: SparkleIcon, color: colors.accent }}
            value={planCount === null ? undefined : planCountLabel(t, planCount)}
            onPress={() => router.push('/reasons-and-plans')}
          />
          <NavRow
            label={t('settings.reminders')}
            icon={{ icon: BellIcon, color: colors.gold }}
            value={
              reminders === null
                ? undefined
                : remindersValue(t, reminders, translation.language, hour12)
            }
            onPress={() => router.push('/reminders')}
          />
          <NavRow
            label={t('settings.lock')}
            icon={{ icon: LockIcon, color: colors.teal }}
            value={lockValue(t, lock.settings, lock.security, Platform.OS)}
            onPress={() => router.push('/lock-settings')}
          />
          {identity !== null && (
            <NavRow
              label={t('settings.discreet')}
              icon={{ icon: NotebookIcon, color: colors.teal }}
              value={identityValue(t, identity)}
              onPress={() => router.push('/discreet')}
            />
          )}
          <LanguageRow preference={preference} onChoose={(next) => void choose(next)} />
          {filter.state !== 'unavailable' && (
            <NavRow
              label={t('settings.filter')}
              icon={{ icon: ShieldIcon, color: colors.accent }}
              value={filterValue(t, filter)}
              onPress={() => router.push('/filter')}
            />
          )}
        </RowGroup>
        {saveFailed && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            {t('settings.languageSaveFailed')}
          </Text>
        )}
        <RowGroup>
          <NavRow
            label={t('settings.help')}
            icon={{ icon: HeartIcon, color: colors.teal }}
            onPress={() => router.push('/help')}
          />
          <NavRow
            label={t('settings.about')}
            icon={{ icon: InfoIcon, color: colors.textSecondary }}
            onPress={() => router.push('/about')}
          />
        </RowGroup>
        <RowGroup>
          {backupNative !== null && (
            <NavRow
              label={t('settings.backup')}
              icon={{ icon: DocumentIcon, color: colors.accent }}
              onPress={() => router.push('/backup')}
            />
          )}
          {backupNative !== null && (
            <NavRow
              label={t('settings.restore')}
              icon={{ icon: DocumentIcon, color: colors.accent }}
              onPress={() => router.push('/restore')}
            />
          )}
          {backupNative !== null && (
            <NavRow
              label={t('settings.export')}
              icon={{ icon: DocumentIcon, color: colors.accent }}
              onPress={() => router.push('/export')}
            />
          )}
          <NavRow
            label={t('settings.erase')}
            icon={{ icon: TrashIcon, color: colors.danger }}
            destructive
            accessibilityHint={t('settings.eraseHint')}
            onPress={() => router.push('/erase')}
          />
        </RowGroup>
        {version !== undefined && <PrivateLine text={t('settings.footer', { version })} />}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.l,
    paddingBottom: spacing.l,
  },
  error: {
    ...typography.body,
    textAlign: 'center',
    color: colors.text,
  },
});
