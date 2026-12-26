import type { ColorSchemeName } from 'react-native';

import type { ThemeName } from '@/ui/palettes';

// What the person chose in the settings: a theme, or the phone's, which flust then follows.
export const PHONE_THEME = 'phone';
export type ThemePreference = ThemeName | typeof PHONE_THEME;
export const themePreferences = [PHONE_THEME, 'light', 'dark'] as const;

// A stored value that is missing or unknown means the phone's theme, so a damaged setting, or one
// written by a later flust, never blocks startup.
export function toThemePreference(stored: string | null): ThemePreference {
  return themePreferences.find((preference) => preference === stored) ?? PHONE_THEME;
}

// Dark when the phone does not say, as for what renders outside any theme.
export function themeOf(
  preference: ThemePreference,
  phone: ColorSchemeName | null | undefined,
): ThemeName {
  if (preference !== PHONE_THEME) return preference;
  return phone === 'light' ? 'light' : 'dark';
}
