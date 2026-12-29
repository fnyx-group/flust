import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
import { HelpInPlace } from '@/features/help/help-in-place';
import { countsAsAttempt } from '@/features/lock/auth-outcome';
import { waitLabel } from '@/features/lock/labels';
import { authenticateHoweverLate, type DeviceSecurity } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
import { whenUnanswered } from '@/features/lock/unanswered';
import { useStorage } from '@/features/storage/storage-context';
import { BrandLockup } from '@/ui/brand/brand-lockup';
import { Button } from '@/ui/button';
import { useIgnoreLateTaps } from '@/ui/late-taps';
import { MoreBelow, useMoreBelow } from '@/ui/more-below';
import { OverlaysHiddenContext } from '@/ui/overlays';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

type LockScreenProps = {
  security: DeviceSecurity;
  attempts: Attempts;
  onAttempts: (attempts: Attempts) => void;
  onUnlock: () => void;
};

// `helped` once the help was opened after it was given up: its success then opens nothing.
type Attempt = { givenUp: boolean; helped: boolean };

// The system prompt offers the device passcode itself. With biometrics, "Enter passcode" opens
// the same prompt; without them, the passcode is the only way, so it is the main button.
export function LockScreen({ security, attempts, onAttempts, onUnlock }: LockScreenProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const storage = useStorage();
  const lock = useLock();
  const [busy, setBusy] = useState(false);
  const [lockout, setLockout] = useState(false);
  const [helping, setHelping] = useState(false);
  const largeText = useLargeText();
  useIgnoreLateTaps(helping);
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
    const attempt: Attempt = { givenUp: false, helped: false };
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
      if (!attempt.helped) open();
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

  // Not while an attempt runs, whose prompt would come over the numbers. One given up may still
  // answer: its success does not take the help away, and its failure counts, or the help would make
  // attempts free.
  function openHelp() {
    const attempt = latest.current;
    if (attempt !== null) {
      if (!attempt.givenUp) return;
      attempt.helped = true;
    }
    setHelping(true);
  }

  // The numbers alone, still locked, also after a call. The wait goes on under them. Sheets are
  // hidden while flust is locked, but the one of the countries belongs to the help.
  if (helping) {
    return (
      <OverlaysHiddenContext value={false}>
        <HelpInPlace onBack={() => setHelping(false)} />
      </OverlaysHiddenContext>
    );
  }

  const biometric = security.kind === 'biometric';
  const buttons = (
    <View style={styles.bottom}>
      {(waiting || lockout) && (
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          {waiting ? waitLabel(t, remaining) : t('lock.lockout')}
        </Text>
      )}
      <Button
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
      <Button
        variant="plain"
        label={t('help.title')}
        accessibilityHint={t('help.openHint')}
        onPress={openHelp}
        disabled={busy}
      />
    </View>
  );
  if (largeText) return <ScrolledLock>{buttons}</ScrolledLock>;
  // The lockup scrolls when it does not fit, and the buttons stay in place.
  return (
    <Screen bottomInset>
      <ScrollView>
        <Lockup />
      </ScrollView>
      {buttons}
    </Screen>
  );
}

// With large text the buttons may be taller than a small phone, so everything scrolls. They are at
// the bottom when it all fits, and a sign shows when some of them are under the edge.
function ScrolledLock({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const { more, watch } = useMoreBelow();
  return (
    <Screen bottomInset>
      <ScrollView contentContainerStyle={styles.scrolled} alwaysBounceVertical={false} {...watch}>
        <Lockup />
        {children}
      </ScrollView>
      <View style={styles.edge}>
        <MoreBelow shown={more} />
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

// From the top, so that it is at the same place with buttons under it or without.
function Lockup({ covered = false }: { covered?: boolean }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const largeText = useLargeText();
  return (
    <View style={[styles.lockup, !largeText && { paddingTop: TOP_SHARE * height }]}>
      <BrandLockup />
      <Text style={[styles.status, covered && styles.invisible]}>{t('lock.locked')}</Text>
    </View>
  );
}

const TOP_SHARE = 0.1;

const useStyles = makeStyles(({ colors }) => ({
  // A cover hides its content whatever its height.
  cover: {
    flex: 1,
    overflow: 'hidden',
  },
  lockup: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  status: {
    ...typography.bodyLarge,
    color: colors.textSecondary,
  },
  // Keeps the lockup where the lock screen puts it.
  invisible: {
    opacity: 0,
  },
  scrolled: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  // The room of the sign, kept so that nothing moves when it shows.
  edge: {
    height: spacing.m,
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
