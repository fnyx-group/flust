import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';

import { HomeIcon, JournalIcon, RanksIcon, SettingsIcon, type Icon } from '@/ui/icons';
import type { Theme } from '@/ui/palettes';
import { TabBarButton } from '@/ui/tab-bar-button';
import { TabLabel } from '@/ui/tab-label';
import { sizes } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

function tabIcon(ItemIcon: Icon, { colors }: Theme) {
  return function TabIcon({ focused }: { focused: boolean }) {
    return <ItemIcon color={focused ? colors.text : colors.textSecondary} size={sizes.tabIcon} />;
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
        name="journey"
        options={{ title: t('tabs.journey'), tabBarIcon: tabIcon(RanksIcon, theme) }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: t('tabs.settings'), tabBarIcon: tabIcon(SettingsIcon, theme) }}
      />
    </Tabs>
  );
}
