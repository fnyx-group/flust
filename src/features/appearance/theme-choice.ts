import { useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';

import {
  DEFAULT_THEME,
  themeOf,
  type ThemePreference,
} from '@/features/appearance/theme-preference';
import type { ThemeName } from '@/ui/palettes';

// The choice this run of flust applies, like the language that i18n holds. Null until storage has
// opened, since the choice is only kept in the encrypted settings: flust is then in its default
// theme. Shared by every root, so a new one after Android recreates the activity starts in the
// right theme.
let current: ThemePreference | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function applyTheme(preference: ThemePreference | null): void {
  current = preference;
  listeners.forEach((listener) => listener());
}

export function useThemePreference(): ThemePreference | null {
  return useSyncExternalStore(subscribe, () => current);
}

export function useThemeName(): ThemeName {
  return themeOf(useThemePreference() ?? DEFAULT_THEME, useColorScheme());
}
