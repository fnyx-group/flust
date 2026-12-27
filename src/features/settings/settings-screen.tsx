import { useRouter, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { filterView } from '@/domain/filter-state';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '@/domain/reminders';
import { applyTheme } from '@/features/appearance/theme-choice';
import {
  themePreferences,
  toThemePreference,
  type ThemePreference,
} from '@/features/appearance/theme-preference';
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
import { ChoiceRow } from '@/features/settings/choice-row';
import { languageLabel, planCountLabel, themeLabel } from '@/features/settings/labels';
import { useSavedChoice } from '@/features/settings/use-saved-choice';
import { useStorage } from '@/features/storage/storage-context';
import { i18n } from '@/lib/i18n';
import {
  DEVICE_LANGUAGE,
  getDeviceLanguage,
  languageOf,
  supportedLanguages,
  toPreference,
  type LanguagePreference,
} from '@/lib/i18n/language';
import { BellIcon } from '@/ui/icons/bell-icon';
import { ContrastIcon } from '@/ui/icons/contrast-icon';
import { DocumentIcon } from '@/ui/icons/document-icon';
import { GlobeIcon } from '@/ui/icons/globe-icon';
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
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

const LANGUAGES: readonly LanguagePreference[] = [DEVICE_LANGUAGE, ...supportedLanguages];

// Only what works in this version: the filter shows only where it exists. The backup, its restore
// and the export are on both. The values are read again each time the tab comes into focus, since
// the screens behind the rows change them.
export function SettingsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { t, i18n: translation } = useTranslation();
  const storage = useStorage();
  const lock = useLock();
  const [reminders, setReminders] = useState<ReminderSettings | null>(null);
  const [{ hour12 }] = useState(deviceCalendar);
  const [planCount, setPlanCount] = useState<number | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [language, setLanguage] = useState<LanguagePreference | null>(null);
  const [theme, setTheme] = useState<ThemePreference | null>(null);
  const version = appVersion();
  const { status: filterStatus } = useFilterStatus();
  const filter = filterView(filterStatus);

  useFocusEffect(
    useCallback(() => {
      let active = true;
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
      // Only this screen changes the language and the theme, so a read never replaces a choice made
      // here. One that fails leaves the row without a value, until the next time.
      void storage.settings.loadLanguage().then((result) => {
        if (active && result.ok) setLanguage((known) => known ?? toPreference(result.value));
      });
      void storage.settings.loadTheme().then((result) => {
        if (active && result.ok) setTheme((known) => known ?? toThemePreference(result.value));
      });
      return () => {
        active = false;
      };
    }, [storage]),
  );

  const languageChoice = useSavedChoice<LanguagePreference>({
    save: (next) => storage.settings.saveLanguage(next),
    apply: async (next) => {
      setLanguage(next);
      await i18n.changeLanguage(languageOf(next, getDeviceLanguage()));
      requestReminderSync();
    },
    failure: 'settings.languageSaveFailed',
  });
  const themeChoice = useSavedChoice({
    save: (next: ThemePreference) => storage.settings.saveTheme(next),
    apply: (next) => {
      setTheme(next);
      applyTheme(next);
    },
    failure: 'settings.themeSaveFailed',
  });
  const failures = [languageChoice.failure, themeChoice.failure].filter((key) => key !== null);

  return (
    <Screen>
      <ScrollView
        titled
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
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
            icon={{ icon: BellIcon, color: colors.moment }}
            value={
              reminders === null
                ? undefined
                : remindersValue(t, reminders, translation.language, hour12)
            }
            onPress={() => router.push('/reminders')}
          />
          <NavRow
            label={t('settings.lock')}
            icon={{ icon: LockIcon, color: colors.calm }}
            value={lockValue(t, lock.settings, lock.security, Platform.OS)}
            onPress={() => router.push('/lock-settings')}
          />
          {identity !== null && (
            <NavRow
              label={t('settings.discreet')}
              icon={{ icon: NotebookIcon, color: colors.calm }}
              value={identityValue(t, identity)}
              onPress={() => router.push('/discreet')}
            />
          )}
          <ChoiceRow
            label={t('settings.language')}
            accessibilityHint={t('settings.languageHint')}
            icon={GlobeIcon}
            choices={LANGUAGES}
            labelOf={(choice) => languageLabel(t, choice)}
            chosen={language}
            onChoose={(next) => void languageChoice.choose(next)}
          />
          <ChoiceRow
            label={t('settings.theme')}
            accessibilityHint={t('settings.themeHint')}
            icon={ContrastIcon}
            choices={themePreferences}
            labelOf={(choice) => themeLabel(t, choice)}
            chosen={theme}
            onChoose={(next) => void themeChoice.choose(next)}
          />
          {filter.state !== 'unavailable' && (
            <NavRow
              label={t('settings.filter')}
              icon={{ icon: ShieldIcon, color: colors.accent }}
              value={filterValue(t, filter)}
              onPress={() => router.push('/filter')}
            />
          )}
        </RowGroup>
        {failures.map((failure) => (
          <Text
            key={failure}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={styles.error}
          >
            {t(failure)}
          </Text>
        ))}
        <RowGroup>
          <NavRow
            label={t('settings.help')}
            icon={{ icon: HeartIcon, color: colors.calm }}
            onPress={() => router.push('/help')}
          />
          <NavRow
            label={t('settings.about')}
            icon={{ icon: InfoIcon, color: colors.textSecondary }}
            onPress={() => router.push('/about')}
          />
        </RowGroup>
        <RowGroup>
          <NavRow
            label={t('settings.backup')}
            icon={{ icon: DocumentIcon, color: colors.accent }}
            onPress={() => router.push('/backup')}
          />
          <NavRow
            label={t('settings.restore')}
            icon={{ icon: DocumentIcon, color: colors.accent }}
            onPress={() => router.push('/restore')}
          />
          <NavRow
            label={t('settings.export')}
            icon={{ icon: DocumentIcon, color: colors.accent }}
            onPress={() => router.push('/export')}
          />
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

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.l,
    paddingBottom: spacing.l,
  },
  error: {
    ...typography.body,
    textAlign: 'center',
    color: colors.text,
  },
}));
