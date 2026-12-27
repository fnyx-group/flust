import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, View } from 'react-native';

import { useThemeName, useThemePreference } from '@/features/appearance/theme-choice';
import { SystemBarsContext } from '@/features/appearance/system-bars';
import { PHONE_THEME } from '@/features/appearance/theme-preference';
import { flustPrivacy } from '@/features/shared/flust-privacy';
import { makeStyles, ThemeProvider, useTheme } from '@/ui/theme-context';

// Gives the whole app the theme the person chose, or the phone's, and passes it on to what does
// not read it. A change only gives new colors to what is mounted: nothing is mounted again, so no
// text is lost and a locked app stays locked (docs/decisions/0064-light-and-dark-themes.md).
export function AppTheme({ children }: { children: ReactNode }) {
  const name = useThemeName();
  useNativeTheme();
  return (
    <ThemeProvider name={name}>
      <SystemTheme>{children}</SystemTheme>
    </ThemeProvider>
  );
}

// What the system draws inside flust, such as the keyboard on iOS and the dialogs of the app, takes
// the chosen theme too. Android forgets it when it recreates the activity, and the new root sets it
// again as it mounts. Never through expo-system-ui, which would write a color in clear on the
// phone, and with it the choice.
function useNativeTheme() {
  const preference = useThemePreference();
  useEffect(() => {
    Appearance.setColorScheme(preference === PHONE_THEME ? 'auto' : preference);
  }, [preference]);
}

// The navigation library, the system bars, and the color behind the screens. The bars also follow a
// screen that keeps its colors in every theme, for as long as it holds them.
function SystemTheme({ children }: { children: ReactNode }) {
  const { dark, colors } = useTheme();
  const styles = useStyles();
  const navigationTheme = useMemo(() => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.background,
        text: colors.text,
        border: colors.separator,
      },
    };
  }, [dark, colors]);

  // The last screen that asked has them, so that one opening over another takes them at once.
  const [held, setHeld] = useState<readonly { dark: boolean }[]>([]);
  const holdBars = useCallback((holdDark: boolean) => {
    const hold = { dark: holdDark };
    setHeld((holds) => [...holds, hold]);
    return () => setHeld((holds) => holds.filter((other) => other !== hold));
  }, []);
  const darkBars = held.at(-1)?.dark ?? dark;

  // React Native sets the buttons of the Android navigation bar once, as the activity is created.
  useEffect(() => {
    void flustPrivacy?.setDarkNavigationBar?.(darkBars).catch(() => undefined);
  }, [darkBars]);

  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={darkBars ? 'light' : 'dark'} />
      <SystemBarsContext value={holdBars}>
        <View style={styles.root}>{children}</View>
      </SystemBarsContext>
    </NavigationThemeProvider>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
}));
