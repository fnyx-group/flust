import { BarlowCondensed_500Medium } from '@expo-google-fonts/barlow-condensed/500Medium';
import { BarlowCondensed_600SemiBold } from '@expo-google-fonts/barlow-condensed/600SemiBold';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useMemo, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';

import { LaunchGate } from '@/features/errors/launch-gate';
import { installErrorHandlers } from '@/features/errors/report-error';
import { useFilterResume } from '@/features/filter/use-filter-resume';
import { LockGate } from '@/features/lock/lock-gate';
import { useHeldNavigation } from '@/features/lock/use-held-navigation';
import { useCurrentRoot } from '@/features/navigation/current-root';
import { useNotificationTaps } from '@/features/reminders/use-notification-taps';
import { useReminderSync } from '@/features/reminders/use-reminder-sync';
import { SessionGate } from '@/features/session/session-gate';
import { useSession } from '@/features/session/session-context';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { EraseGate } from '@/features/storage/erase-gate';
import { StorageGate } from '@/features/storage/storage-gate';
import { i18n } from '@/lib/i18n';
import { fonts } from '@/ui/theme';
import { ThemeProvider, useTheme } from '@/ui/theme-context';

// A splash screen that could not be held only hides early.
SplashScreen.preventAutoHideAsync().catch(() => undefined);
installErrorHandlers();

export { RootErrorBoundary as ErrorBoundary } from '@/features/errors/root-error-boundary';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [fonts.regular]: Manrope_400Regular,
    [fonts.medium]: Manrope_500Medium,
    [fonts.semiBold]: Manrope_600SemiBold,
    [fonts.bold]: Manrope_700Bold,
    [fonts.extraBold]: Manrope_800ExtraBold,
    [fonts.numberMedium]: BarlowCondensed_500Medium,
    [fonts.numberSemiBold]: BarlowCondensed_600SemiBold,
  });
  const ready = fontsLoaded || fontError !== null;

  // The splash screen stays up until a gate shows a first screen: an erase that failed, safe mode,
  // a storage failure, the lock or the first screen of the session.
  if (!ready) return null;

  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider name="dark">
        <SystemTheme>
          <EraseGate>
            {(erased, onEraseFailed) => (
              <LaunchGate erased={erased} onEraseFailed={onEraseFailed}>
                <StorageGate>
                  <LockGate>
                    <SessionGate>
                      <RootStack />
                    </SessionGate>
                  </LockGate>
                </StorageGate>
              </LaunchGate>
            )}
          </EraseGate>
        </SystemTheme>
      </ThemeProvider>
    </I18nextProvider>
  );
}

// Passes the theme on to what does not read it: the navigation library and the status bar.
function SystemTheme({ children }: { children: ReactNode }) {
  const { dark, colors } = useTheme();
  const navigationTheme = useMemo(
    () => ({
      ...DarkTheme,
      dark,
      colors: {
        ...DarkTheme.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.background,
        text: colors.text,
        border: colors.separator,
      },
    }),
    [dark, colors],
  );
  return (
    <NavigationThemeProvider value={navigationTheme}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {children}
    </NavigationThemeProvider>
  );
}

// Screens shown over the others slide up as cards rather than native modals: a native modal
// would sit above the lock cover, which is drawn inside the app. With Reduce Motion on, every
// screen fades in instead of sliding: the system setting does not reach these transitions.
const COVERING = { animation: 'slide_from_bottom', gestureEnabled: false } as const;
const COVERING_STILL = { animation: 'fade', gestureEnabled: false } as const;

// Until a journey exists, the onboarding is the only reachable screen. Finishing it sets the
// journey, and the router then moves to the first screen that became available: the home tab.
function RootStack() {
  const { journey } = useSession();
  const started = journey !== null;
  const reduceMotion = useReduceMotion() !== false;
  const covering = reduceMotion ? COVERING_STILL : COVERING;
  const isCurrentRoot = useCurrentRoot();
  useReminderSync();
  useNotificationTaps(isCurrentRoot);
  useHeldNavigation(isCurrentRoot);
  useFilterResume();
  return (
    <Stack screenOptions={{ headerShown: false, ...(reduceMotion && { animation: 'fade' }) }}>
      {/* Without a journey, the restore screen is open too: the onboarding is named so that a
          guarded screen never falls back to it. A route name replaces the guarded screens in the
          same render, and fails at once if no route has it. */}
      <Stack.Protected guard={started} redirectTo={{ name: 'onboarding' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="emergency" options={covering} />
        <Stack.Screen name="check-in" />
        <Stack.Screen name="note" options={covering} />
        <Stack.Screen name="reasons-and-plans" />
        <Stack.Screen name="reason" />
        <Stack.Screen name="plan" />
        <Stack.Screen name="about" />
        <Stack.Screen name="error-report" />
        <Stack.Screen name="help" />
        <Stack.Screen name="backup" />
        <Stack.Screen name="export" />
        <Stack.Screen name="erase" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="lock-settings" />
        <Stack.Screen name="discreet" />
        <Stack.Screen name="filter" />
        <Stack.Screen name="licenses" />
        <Stack.Screen name="statistics" />
        <Stack.Screen name="lapse" options={covering} />
        <Stack.Screen name="rank-unlocked" options={covering} />
      </Stack.Protected>
      <Stack.Protected guard={!started}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      {/* From the welcome screen and from the settings: it says what it replaces when there is a
          journey. */}
      <Stack.Screen name="restore" />
    </Stack>
  );
}
