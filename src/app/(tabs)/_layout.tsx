import { Tabs } from 'expo-router/js-tabs';
import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';

import { HomeIcon } from '@/ui/icons/home-icon';
import { JournalIcon } from '@/ui/icons/journal-icon';
import type { IconProps } from '@/ui/icons/line-icon';
import { RanksIcon } from '@/ui/icons/ranks-icon';
import { SettingsIcon } from '@/ui/icons/settings-icon';
import type { Theme } from '@/ui/palettes';
import { TabBarButton } from '@/ui/tab-bar-button';
import { TabLabel } from '@/ui/tab-label';
import { useTheme } from '@/ui/theme-context';

function tabIcon(Icon: ComponentType<IconProps>, { colors }: Theme) {
  return function TabIcon({ focused }: { focused: boolean }) {
    return <Icon color={focused ? colors.accent : colors.textSecondary} />;
  };
}

export default function TabsLayout() {
  const theme = useTheme();
  const { colors } = theme;
  const { t } = useTranslation();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabel: TabLabel,
        tabBarButton: TabBarButton,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopWidth: 1,
          borderTopColor: colors.separator,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t('tabs.home'), tabBarIcon: tabIcon(HomeIcon, theme) }}
      />
      <Tabs.Screen
        name="journal"
        options={{ title: t('tabs.journal'), tabBarIcon: tabIcon(JournalIcon, theme) }}
      />
      <Tabs.Screen
        name="ranks"
        options={{ title: t('tabs.ranks'), tabBarIcon: tabIcon(RanksIcon, theme) }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: t('tabs.settings'), tabBarIcon: tabIcon(SettingsIcon, theme) }}
      />
    </Tabs>
  );
}
