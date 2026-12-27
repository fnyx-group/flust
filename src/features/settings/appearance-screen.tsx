import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { applyTheme } from '@/features/appearance/theme-choice';
import {
  themePreferences,
  toThemePreference,
  type ThemePreference,
} from '@/features/appearance/theme-preference';
import { ChoiceScreen } from '@/features/settings/choice-screen';
import { themeLabel } from '@/features/settings/labels';
import { useSavedChoice } from '@/features/settings/use-saved-choice';
import { useStorage } from '@/features/storage/storage-context';
import { DarkThemeIcon, DeviceIcon, LightThemeIcon, type Icon } from '@/ui/icons';

const ICONS: Readonly<Record<ThemePreference, Icon>> = {
  phone: DeviceIcon,
  light: LightThemeIcon,
  dark: DarkThemeIcon,
};

export function AppearanceScreen() {
  const { t } = useTranslation();
  const storage = useStorage();
  const [theme, setTheme] = useState<ThemePreference | null>(null);

  // A read that ends late never replaces a choice made here.
  useEffect(() => {
    void storage.settings.loadTheme().then((result) => {
      if (result.ok) setTheme((known) => known ?? toThemePreference(result.value));
    });
  }, [storage]);

  const { choose, failure } = useSavedChoice<ThemePreference>({
    save: (next) => storage.settings.saveTheme(next),
    apply: (next) => {
      setTheme(next);
      applyTheme(next);
    },
    failure: 'settings.themeSaveFailed',
  });

  return (
    <ChoiceScreen
      label={t('settings.theme')}
      title={t('settings.themeScreen.title')}
      options={themePreferences.map((choice) => ({
        key: choice,
        label: themeLabel(t, choice),
        icon: ICONS[choice],
      }))}
      chosen={theme}
      onChoose={(next) => void choose(next)}
      failure={failure === null ? null : t(failure)}
    />
  );
}
