import { useCallback, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { filterView } from '@/domain/filter-state';
import { DEFAULT_REMINDER_SETTINGS, type ReminderSettings } from '@/domain/reminders';
import { toThemePreference, type ThemePreference } from '@/features/appearance/theme-preference';
import { blocksValue } from '@/features/blocks/labels';
import { useBlocksStatus } from '@/features/blocks/use-app-blocks';
import { readIdentity, type Identity } from '@/features/discreet/identity';
import { identityValue } from '@/features/discreet/labels';
import { filterValue } from '@/features/filter/labels';
import { useFilterStatus } from '@/features/filter/use-filter-status';
import { lockValue } from '@/features/lock/labels';
import { useLock } from '@/features/lock/lock-context';
import { useFocusEffect } from '@/features/navigation/use-focus-effect';
import { useRouter } from '@/features/navigation/use-router';
import { remindersValue } from '@/features/reminders/labels';
import { notifier } from '@/features/reminders/notifier';
import { deviceCalendar } from '@/features/shared/device-time';
import { appVersion } from '@/features/settings/app-version';
import { languageLabel, planCountLabel, themeLabel } from '@/features/settings/labels';
import { useStorage } from '@/features/storage/storage-context';
import { toPreference, type LanguagePreference } from '@/lib/i18n/language';
import { AppIcon } from '@/ui/brand/app-icon';
import {
  BlocksIcon,
  DataIcon,
  DiscreetIcon,
  FilterIcon,
  FilterOnIcon,
  InfoIcon,
  LanguageIcon,
  LockIcon,
  ReasonsIcon,
  RemindersIcon,
  SupportIcon,
  ThemeIcon,
  TrustedPersonIcon,
} from '@/ui/icons';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScreenTitle } from '@/ui/screen-title';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// Only what works in this version: the filter and the blocked apps show only where they exist. The values are read again
// each time the tab comes into focus, since the screens behind the rows change them.
export function SettingsScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { t, i18n: translation } = useTranslation();
  const storage = useStorage();
  const lock = useLock();
  const [reminders, setReminders] = useState<ReminderSettings | null>(null);
  const [{ hour12 }] = useState(deviceCalendar);
  const [planCount, setPlanCount] = useState<number | null>(null);
  // Without the name: the settings are open to anyone who looks at the screen.
  const [hasTrustedPerson, setHasTrustedPerson] = useState(false);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [language, setLanguage] = useState<LanguagePreference | null>(null);
  const [theme, setTheme] = useState<ThemePreference | null>(null);
  const version = appVersion();
  const { status: filterStatus } = useFilterStatus();
  const filter = filterView(filterStatus);
  const { status: blocks } = useBlocksStatus();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void storage.profile.loadEntries().then((result) => {
        if (active && result.ok) setPlanCount(result.value.plans.length);
      });
      void storage.trustedPerson.load().then((result) => {
        if (!active || !result.ok) return;
        setHasTrustedPerson(result.value !== null && result.value !== 'unreadable');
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
      // A read that fails leaves the row without a value, until the next time.
      void storage.settings.loadLanguage().then((result) => {
        if (active && result.ok) setLanguage(toPreference(result.value));
      });
      void storage.settings.loadTheme().then((result) => {
        if (active && result.ok) setTheme(toThemePreference(result.value));
      });
      return () => {
        active = false;
      };
    }, [storage]),
  );

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.title}>
            <ScreenTitle beside={sizes.settingsMark + spacing.l}>{t('tabs.settings')}</ScreenTitle>
          </View>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <AppIcon size={sizes.settingsMark} />
          </View>
        </View>
        <RowGroup>
          <NavRow
            label={t('settings.reasonsAndPlans')}
            icon={ReasonsIcon}
            value={planCount === null ? undefined : planCountLabel(t, planCount)}
            onPress={() => router.push('/reasons-and-plans')}
          />
          <NavRow
            label={t('settings.trustedPerson')}
            icon={TrustedPersonIcon}
            value={hasTrustedPerson ? t('settings.trustedPersonAdded') : undefined}
            onPress={() => router.push('/trusted-person')}
          />
          <NavRow
            label={t('settings.reminders')}
            icon={RemindersIcon}
            value={
              reminders === null
                ? undefined
                : remindersValue(t, reminders, translation.language, hour12)
            }
            onPress={() => router.push('/reminders')}
          />
          <NavRow
            label={t('settings.language')}
            icon={LanguageIcon}
            value={language === null ? undefined : languageLabel(t, language)}
            accessibilityHint={t('settings.languageHint')}
            onPress={() => router.push('/language')}
          />
          <NavRow
            label={t('settings.theme')}
            icon={ThemeIcon}
            value={theme === null ? undefined : themeLabel(t, theme)}
            accessibilityHint={t('settings.themeHint')}
            onPress={() => router.push('/appearance')}
          />
        </RowGroup>
        <View style={styles.section}>
          <SectionLabel>{t('settings.privacy')}</SectionLabel>
          <RowGroup>
            {filter.state !== 'unavailable' && (
              <NavRow
                label={t('settings.filter')}
                icon={filter.state === 'on' ? FilterOnIcon : FilterIcon}
                value={filterValue(t, filter)}
                onPress={() => router.push('/filter')}
              />
            )}
            {blocks !== null && (
              <NavRow
                label={t('settings.blocks')}
                icon={BlocksIcon}
                value={blocksValue(t, blocks)}
                onPress={() => router.push('/blocked-apps')}
              />
            )}
            <NavRow
              label={t('settings.lock')}
              icon={LockIcon}
              value={lockValue(t, lock.settings, lock.security, Platform.OS)}
              onPress={() => router.push('/lock-settings')}
            />
            {identity !== null && (
              <NavRow
                label={t('settings.discreet')}
                icon={DiscreetIcon}
                value={identityValue(t, identity)}
                onPress={() => router.push('/discreet')}
              />
            )}
            <NavRow
              label={t('settings.data.row')}
              icon={DataIcon}
              onPress={() => router.push('/data')}
            />
          </RowGroup>
        </View>
        <View style={styles.section}>
          <SectionLabel>{t('settings.resources')}</SectionLabel>
          <RowGroup>
            <NavRow
              label={t('settings.help')}
              icon={SupportIcon}
              onPress={() => router.push('/help')}
            />
            <NavRow
              label={t('settings.about')}
              icon={InfoIcon}
              onPress={() => router.push('/about')}
            />
          </RowGroup>
        </View>
        {version !== undefined && (
          <Text style={styles.version}>{t('settings.footer', { version })}</Text>
        )}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.l,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
  },
  title: {
    flex: 1,
  },
  section: {
    gap: spacing.m,
  },
  version: {
    ...typography.detail,
    textAlign: 'center',
    color: colors.textSecondary,
  },
}));
