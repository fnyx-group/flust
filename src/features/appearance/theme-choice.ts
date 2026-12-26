import { useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';

import { PHONE_THEME, themeOf, type ThemePreference } from '@/features/appearance/theme-preference';
import type { ThemeName } from '@/ui/palettes';

// The choice this run of flust applies, like the language that i18n holds. It is the phone's theme
// until storage has opened, since the choice is only kept in the encrypted settings. Shared by
// every root, so a new one after Android recreates the activity starts in the right theme.
let current: ThemePreference = PHONE_THEME;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function applyTheme(preference: ThemePreference): void {
  current = preference;
  listeners.forEach((listener) => listener());
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, () => current);
}

export function useThemeName(): ThemeName {
  return themeOf(useThemePreference(), useColorScheme());
}
