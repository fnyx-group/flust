import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Platform,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { NO_ATTEMPTS, recordFailure, type Attempts } from '@/domain/lock';
import { useCountdown } from '@/features/clock/use-countdown';
import { countsAsAttempt } from '@/features/lock/auth-outcome';
import { waitLabel } from '@/features/lock/labels';
import { authenticateHoweverLate, type DeviceSecurity } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
import { whenUnanswered } from '@/features/lock/unanswered';
import { useStorage } from '@/features/storage/storage-context';
import { BrandLockup } from '@/ui/brand/brand-lockup';
import { Button } from '@/ui/button';
import { drawingSize } from '@/ui/drawing-size';
import { LockIcon, UnlockedIcon } from '@/ui/icons';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';
import { StillWave } from '@/ui/wave-drawing';

type LockScreenProps = {
  security: DeviceSecurity;
  attempts: Attempts;
  onAttempts: (attempts: Attempts) => void;
  onUnlock: () => void;
};

type Attempt = { givenUp: boolean };

// The system prompt offers the device passcode itself. With biometrics, "Enter passcode" opens
// the same prompt; without them, the passcode is the only way, so it is the main button.
export function LockScreen({ security, attempts, onAttempts, onUnlock }: LockScreenProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const storage = useStorage();
  const lock = useLock();
  const [busy, setBusy] = useState(false);
  const [lockout, setLockout] = useState(false);
  // The only attempt whose answer counts. One given up keeps it, in case its prompt was only late,
  // until a new attempt, or until flust leaves: whoever comes back is asked again.
  const latest = useRef<Attempt | null>(null);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' && latest.current?.givenUp === true) latest.current = null;
    });
    return () => {
      subscription.remove();
      latest.current = null;
    };
  }, []);

  function store(next: Attempts) {
    void storage.lock.saveAttempts(next, Date.now());
  }

  const wait = useMemo(() => ({ ms: attempts.waitMs }), [attempts.waitMs]);
  const remaining = useCountdown(wait, {
    save: (waitMs) => store({ ...attempts, waitMs }),
    onEnd: () => {
      const next = { ...attempts, waitMs: 0 };
      onAttempts(next);
      store(next);
    },
  });
  const waiting = remaining > 0;

  function announce(message: string) {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }

  // The screen lock is read again at each attempt. Only a read that confirms there is none opens
  // without asking, so a device without a passcode is never locked out, and a read that fails
  // never opens the app.
  async function unlock() {
    if (busy || waiting) return;
    const attempt: Attempt = { givenUp: false };
    latest.current = attempt;
    // Frees the buttons when the system does not answer.
    async function answered<T>(answer: Promise<T>): Promise<T> {
      const stopWaiting = whenUnanswered(() => {
        attempt.givenUp = true;
        setBusy(false);
      });
      return answer.finally(stopWaiting);
    }
    setBusy(true);
    setLockout(false);
    const { kind } = await answered(lock.refreshSecurity());
    if (kind === 'none') {
      openPaused();
      return;
    }
    if (latest.current !== attempt) return;
    // No prompt opens by itself long after the tap.
    if (attempt.givenUp) return;
    const outcome = await answered(
      lock.withSystemScreen(() =>
        authenticateHoweverLate({ prompt: t('lock.prompt'), cancel: t('lock.cancel') }),
      ),
    );
    const removed =
      outcome === 'unavailable' && (await answered(lock.refreshSecurity())).kind === 'none';
    if (removed) {
      openPaused();
      return;
    }
    if (latest.current !== attempt) return;
    latest.current = null;
    setBusy(false);
    if (outcome === 'success') {
      open();
      return;
    }
    if (outcome === 'lockout') {
      setLockout(true);
      announce(t('lock.lockout'));
    }
    if (countsAsAttempt(outcome)) {
      const next = recordFailure(attempts);
      onAttempts(next);
      store(next);
      if (next.waitMs > 0) announce(waitLabel(t, next.waitMs));
    }
  }

  function open() {
    clearAttempts();
    onUnlock();
  }

  // The reading itself paused the lock, which opened flust and took this screen away: only the
  // attempts are left to clear. onUnlock would also settle an absence that a newer reading, still
  // running, has to judge.
  function openPaused() {
    setBusy(false);
    clearAttempts();
  }

  function clearAttempts() {
    onAttempts(NO_ATTEMPTS);
    store(NO_ATTEMPTS);
  }

  const biometric = security.kind === 'biometric';
  // The lockup scrolls when large text no longer fits, and the buttons stay in place.
  return (
    <Screen bottomInset>
      <ScrollView
        style={styles.wide}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Lockup />
      </ScrollView>
      <View style={styles.bottom}>
        {(waiting || lockout) && (
          <Text accessibilityLiveRegion="polite" style={styles.message}>
            {waiting ? waitLabel(t, remaining) : t('lock.lockout')}
          </Text>
        )}
        <Button
          icon={UnlockedIcon}
          label={biometric ? t('lock.unlock') : t('lock.usePasscode')}
          onPress={() => void unlock()}
          disabled={busy || waiting}
        />
        {biometric && (
          <Button
            variant="plain"
            label={t('lock.usePasscode')}
            onPress={() => void unlock()}
            disabled={busy || waiting}
          />
        )}
      </View>
    </Screen>
  );
}

// Shown the moment the app leaves the foreground, until it is back and has decided whether to
// ask again. It looks like the lock screen without its buttons, so nothing jumps either way.
export function LockCover() {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <Screen bottomInset>
      <View accessible accessibilityLabel={t('lock.cover')} style={styles.cover}>
        <Lockup covered />
      </View>
    </Screen>
  );
}

// From the top, so that it is at the same place with buttons under it or without. The wave leaves its
// room to large text and to the buttons of a low screen.
function Lockup({ covered = false }: { covered?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const largeText = useLargeText();
  const wave = drawingSize(WAVE, height, largeText);
  return (
    <View style={[styles.lockup, !largeText && { paddingTop: TOP_SHARE * height }]}>
      <BrandLockup />
      <View style={[styles.statusRow, covered && styles.invisible]}>
        <LockIcon color={colors.calm} size={sizes.iconSmall} />
        <Text style={styles.status}>{t('lock.locked')}</Text>
      </View>
      {wave !== null && (
        <View style={styles.wave}>
          <StillWave height={wave} lines={36} />
        </View>
      )}
    </View>
  );
}

const WAVE = { most: 130, least: 56 } as const;
const TOP_SHARE = 0.1;

const useStyles = makeStyles(({ colors }) => ({
  // From one edge of the screen to the other, for the wave.
  wide: {
    flex: 1,
    marginHorizontal: -spacing.screen,
  },
  scroll: {
    paddingHorizontal: spacing.screen,
  },
  // A cover hides its content whatever its height.
  cover: {
    flex: 1,
    marginHorizontal: -spacing.screen,
    paddingHorizontal: spacing.screen,
    overflow: 'hidden',
  },
  lockup: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  wave: {
    alignSelf: 'stretch',
    marginTop: spacing.xl,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  status: {
    ...typography.bodyLarge,
    color: colors.textSecondary,
  },
  // Keeps the lockup where the lock screen puts it.
  invisible: {
    opacity: 0,
  },
  bottom: {
    paddingTop: spacing.m,
    gap: spacing.s,
  },
  message: {
    ...typography.body,
    textAlign: 'center',
    color: colors.text,
    paddingBottom: spacing.s,
  },
}));
