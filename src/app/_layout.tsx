import { InterTight_400Regular } from '@expo-google-fonts/inter-tight/400Regular';
import { InterTight_500Medium } from '@expo-google-fonts/inter-tight/500Medium';
import { InterTight_600SemiBold } from '@expo-google-fonts/inter-tight/600SemiBold';
import { InterTight_700Bold } from '@expo-google-fonts/inter-tight/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { I18nextProvider } from 'react-i18next';

import { AppTheme } from '@/features/appearance/app-theme';
import { useBlocksWatch } from '@/features/blocks/use-app-blocks';
import { LaunchGate } from '@/features/errors/launch-gate';
import { installErrorHandlers } from '@/features/errors/report-error';
import { useIconAction } from '@/features/emergency/use-icon-action';
import { useFilterResume } from '@/features/filter/use-filter-resume';
import { useKeptAppsWatch } from '@/features/kept-apps/use-kept-apps';
import { LockGate } from '@/features/lock/lock-gate';
import { useHeldNavigation } from '@/features/lock/use-held-navigation';
import { CoveredSheets } from '@/features/navigation/covered-sheets';
import { useCurrentRoot } from '@/features/navigation/current-root';
import { isSealScreen } from '@/features/ranks/unlock-params';
import { useNotificationTaps } from '@/features/reminders/use-notification-taps';
import { useReminderSync } from '@/features/reminders/use-reminder-sync';
import { SessionGate } from '@/features/session/session-gate';
import { useSession } from '@/features/session/session-context';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { EraseGate } from '@/features/storage/erase-gate';
import { StorageGate } from '@/features/storage/storage-gate';
import { i18n } from '@/lib/i18n';
import { ignoreLateTaps } from '@/ui/late-taps';
import { fonts } from '@/ui/theme';
import { fixedBackgrounds } from '@/ui/theme-context';

// A splash screen that could not be held only hides early.
SplashScreen.preventAutoHideAsync().catch(() => undefined);
installErrorHandlers();

export { RootErrorBoundary as ErrorBoundary } from '@/features/errors/root-error-boundary';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [fonts.regular]: InterTight_400Regular,
    [fonts.medium]: InterTight_500Medium,
    [fonts.semiBold]: InterTight_600SemiBold,
    [fonts.bold]: InterTight_700Bold,
  });
  const ready = fontsLoaded || fontError !== null;

  // The splash screen stays up until a gate shows a first screen: an erase that failed, safe mode,
  // a storage failure, the lock or the first screen of the session.
  if (!ready) return null;

  return (
    <I18nextProvider i18n={i18n}>
      <AppTheme>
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
      </AppTheme>
    </I18nextProvider>
  );
}

// Screens shown over the others slide up as cards rather than native modals: a native modal
// would sit above the lock cover, which is drawn inside the app. With Reduce Motion on, every
// screen fades in instead of sliding: the system setting does not reach these transitions.
const COVERING = { animation: 'slide_from_bottom', gestureEnabled: false } as const;
const COVERING_STILL = { animation: 'fade', gestureEnabled: false } as const;

// Behind a screen that is dark in every theme, while it comes.
const NIGHT = { contentStyle: { backgroundColor: fixedBackgrounds.dark } } as const;

// A screen that opens, or that another one uncovers as it closes, whatever closed it.
const LISTENERS = { focus: ignoreLateTaps };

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
  useIconAction(isCurrentRoot);
  useFilterResume();
  useBlocksWatch();
  useKeptAppsWatch();
  return (
    <Stack
      screenListeners={LISTENERS}
      screenLayout={({ children }) => <CoveredSheets>{children}</CoveredSheets>}
      screenOptions={{ headerShown: false, ...(reduceMotion && { animation: 'fade' }) }}
    >
      {/* Without a journey, the restore screen is open too: the onboarding is named so that a
          guarded screen never falls back to it. A route name replaces the guarded screens in the
          same render, and fails at once if no route has it. */}
      <Stack.Protected guard={started} redirectTo={{ name: 'onboarding' }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="emergency" options={{ ...covering, ...NIGHT }} />
        {/* It takes the place of the urge screen, which is as dark: a fade, not one more slide. */}
        <Stack.Screen name="held" options={{ animation: 'fade', ...NIGHT }} />
        <Stack.Screen name="moment" options={NIGHT} />
        <Stack.Screen name="moment-breathing" options={{ ...covering, ...NIGHT }} />
        <Stack.Screen name="moment-puzzle" options={{ ...covering, ...NIGHT }} />
        <Stack.Screen name="moment-senses" options={{ ...covering, ...NIGHT }} />
        <Stack.Screen name="reads" options={{ ...covering, ...NIGHT }} />
        <Stack.Screen name="check-in" />
        <Stack.Screen name="note" options={covering} />
        <Stack.Screen name="reasons-and-plans" />
        <Stack.Screen name="reason" />
        <Stack.Screen name="plan" />
        <Stack.Screen name="trusted-person" />
        <Stack.Screen name="language" />
        <Stack.Screen name="appearance" />
        <Stack.Screen name="data" />
        <Stack.Screen name="about" />
        <Stack.Screen name="error-report" />
        <Stack.Screen name="help" />
        <Stack.Screen name="backup" />
        <Stack.Screen name="check-backup" />
        <Stack.Screen name="export" />
        <Stack.Screen name="erase" />
        <Stack.Screen name="reminders" />
        <Stack.Screen name="lock-settings" />
        <Stack.Screen name="discreet" />
        <Stack.Screen name="filter" />
        <Stack.Screen name="blocked-apps" />
        <Stack.Screen name="licenses" />
        <Stack.Screen name="statistics" />
        <Stack.Screen name="ranks" />
        <Stack.Screen name="lapse" options={covering} />
        <Stack.Screen
          name="rank-unlocked"
          options={({ route }) => ({
            ...covering,
            ...(isSealScreen(route.params) && {
              contentStyle: { backgroundColor: fixedBackgrounds.seal },
            }),
          })}
        />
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
