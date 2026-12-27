import { createContext, use, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { paleThemes, themes, type Theme, type ThemeName } from '@/ui/palettes';

// For a screen that is dark in every theme, where the provider does not reach: the background that
// the navigation library draws behind it (src/features/appearance/night-screen.tsx).
export const nightBackground = themes.dark.colors.background;

// The default is a real theme, for what renders above the provider, such as the root error
// boundary.
const ThemeContext = createContext<Theme>(themes.dark);

type ThemeProviderProps = { name: ThemeName; children: ReactNode };

// At the root for the whole app. Another one lower in the tree gives its own theme to what it
// holds, for a screen that keeps the same colors in every theme.
export function ThemeProvider({ name, children }: ThemeProviderProps) {
  return <ThemeContext value={themes[name]}>{children}</ThemeContext>;
}

// For a screen on the pale ground of the theme it is in.
export function PaleGround({ children }: { children: ReactNode }) {
  const { dark } = useTheme();
  return <ThemeContext value={paleThemes[dark ? 'dark' : 'light']}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  return use(ThemeContext);
}

type Styles = Parameters<typeof StyleSheet.create>[0];

// Makes the hook that gives a component its styles. Used at module level, like StyleSheet.create:
// each theme gets one style sheet, built the first time it is shown and kept, so a render never
// builds one again.
export function makeStyles<S extends Styles>(build: (theme: Theme) => S & Styles) {
  const sheets = new Map<Theme, Readonly<S>>();

  function sheetOf(theme: Theme): Readonly<S> {
    const known = sheets.get(theme);
    if (known !== undefined) return known;
    const sheet = StyleSheet.create<S>(build(theme));
    sheets.set(theme, sheet);
    return sheet;
  }

  return function useStyles(): Readonly<S> {
    return sheetOf(useTheme());
  };
}
