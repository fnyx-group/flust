import { useNavigation, useRouter, type ImperativeRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Profile } from '@/data/profile-repository';
import { countdownMs } from '@/domain/urge';
import { NightScreen } from '@/features/appearance/night-screen';
import { ClockContext, useClock } from '@/features/clock/clock-context';
import { createElapsedClock } from '@/features/clock/elapsed-clock';
import { nativeElapsedClockDeps } from '@/features/clock/native-clock';
import { diskSize, flowerSize } from '@/features/emergency/breathing-drawing';
import { BreathingFlower } from '@/features/emergency/breathing-flower';
import { CountdownChip } from '@/features/emergency/countdown-chip';
import { PlansCard, ReasonsList } from '@/features/emergency/profile-cards';
import { QuickActions, TalkAction, WriteAction } from '@/features/emergency/quick-actions';
import { startUrgeVisit, type UrgeVisit } from '@/features/emergency/urge-visit';
import { handOffVisit } from '@/features/emergency/visit-handoff';
import { useWhenFocused } from '@/features/shared/use-when-focused';
import { useStorage } from '@/features/storage/storage-context';
import { plainText } from '@/ui/accent';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { CheckIcon, CloseIcon } from '@/ui/icons';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { maxFontScale, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';
import { useTextScale } from '@/ui/use-text-scale';

// The least height, inside the padding of the screen, for four pinned controls.
const LEAST_FOR_QUICK_ACTIONS = 480;

// Dark in every theme, for a moment that often comes in the evening.
export function EmergencyScreen() {
  return (
    <NightScreen>
      <Emergency />
    </NightScreen>
  );
}

// Everything on this screen runs on the time elapsed since it opened, read on each tick of a
// one-second clock that follows a monotonic time (see createElapsedClock), so a call, the app in
// the background or a change of the phone's time never breaks the countdown or the breathing. The
// plan and the reasons are read in the background and appear when they are ready:
// nothing here waits on storage.
function Emergency() {
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const storage = useStorage();
  const navigation = useNavigation();
  const [openedAt] = useState(() => Date.now());
  const [clock] = useState(() => createElapsedClock(nativeElapsedClockDeps));
  const [profile, setProfile] = useState<Profile | null>(null);
  const visit = useRef<UrgeVisit | null>(null);
  // Set once the lapse screen has taken the visit over: it ends the visit from then on.
  const handedOff = useRef(false);
  const whenFocused = useWhenFocused();

  // Effects can run twice in development; the ref keeps a single visit per screen.
  useEffect(() => {
    visit.current ??= startUrgeVisit(storage.urges, openedAt);
  }, [storage, openedAt]);

  // Every way out removes the screen: the close button, the Android back button, or a button
  // below that has already given its own outcome, which then wins. Unlike unmounting, removal
  // never happens twice in development. The event comes after the cleanup, so unsubscribing waits.
  useEffect(() => {
    const unsubscribe = navigation.addListener('removed', () => {
      if (!handedOff.current) void visit.current?.finish('closed', Date.now());
    });
    return () => queueMicrotask(unsubscribe);
  }, [navigation]);

  useEffect(() => {
    let active = true;
    void storage.profile.load().then((result) => {
      if (active && result.ok) setProfile(result.value);
    });
    return () => {
      active = false;
    };
  }, [storage]);

  function held() {
    void visit.current?.finish('held', Date.now());
    router.back();
  }

  // The visit ends on the lapse screen: as a lapse once it is saved, as closed if the user goes
  // back without saving.
  function lapse() {
    const current = visit.current;
    if (current === null) {
      router.replace('/lapse');
      return;
    }
    handedOff.current = true;
    router.replace({ pathname: '/lapse', params: { visit: handOffVisit(current) } });
  }

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const large = useLargeText();
  const disk = diskSize(useTextScale(maxFontScale.breathingPhase));
  const inside = height - Math.max(spacing.screenTop, insets.top) - insets.bottom - spacing.screen;

  const plans = profile?.plans ?? [];
  const reasons = profile?.reasons ?? [];
  // With large text or on a low screen, the exits alone stay in place. The help then goes over the
  // flower, where it is whole without scrolling (test/breathing-fit.test.ts), and the note under it.
  const pinsQuickActions = !large && inside >= LEAST_FOR_QUICK_ACTIONS;

  const write = () => whenFocused(() => writeNote(router));
  const talk = () => whenFocused(() => openHelp(router));

  return (
    <Screen bottomInset>
      <ClockContext value={clock}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <IconButton
              accessibilityLabel={t('emergency.close')}
              icon={CloseIcon}
              onPress={() => router.back()}
            />
            <CountdownChip />
          </View>
          <View style={styles.intro}>
            <Text accessibilityRole="header" style={styles.title}>
              {plainText(t('emergency.title'))}
            </Text>
            <WaveOver />
          </View>
          {!pinsQuickActions && <TalkAction onTalk={talk} />}
          <BreathingFlower size={flowerSize(width, inside, disk)} />
          {!pinsQuickActions && <WriteAction onWrite={write} />}
          {plans.length > 0 && <PlansCard plans={plans} />}
          {reasons.length > 0 && <ReasonsList reasons={reasons} />}
          <View style={styles.notes}>
            <Text style={styles.note}>{t('emergency.subtitle')}</Text>
            <Text style={styles.note}>{t('emergency.breathing.rhythm')}</Text>
          </View>
        </ScrollView>
        <View style={styles.pinned}>
          {pinsQuickActions && <QuickActions onWrite={write} onTalk={talk} />}
          <View style={styles.exits}>
            <Button icon={CheckIcon} label={t('emergency.held')} onPress={held} />
            <Button variant="plain" label={t('emergency.lapse')} onPress={lapse} />
          </View>
        </View>
      </ClockContext>
    </Screen>
  );
}

// The note opens over this screen, which stays open with its countdown running.
function writeNote(router: ImperativeRouter) {
  router.push('/note');
}

// Help opens over this screen too, so the visit and the countdown keep running underneath. Opening
// it is not recorded.
function openHelp(router: ImperativeRouter) {
  router.push('/help');
}

function isWaveOver(elapsed: number): boolean {
  return countdownMs(elapsed) === 0;
}

// Shown once the countdown reaches zero, and announced once.
function WaveOver() {
  const styles = useStyles();
  const { t } = useTranslation();
  const over = useClock(isWaveOver);
  const text = t('emergency.waveOver');

  useEffect(() => {
    if (over && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  }, [over, text]);

  if (!over) return null;
  return (
    <Text accessibilityLiveRegion="polite" style={styles.waveOver}>
      {text}
    </Text>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: {
    flex: 1,
  },
  content: {
    gap: spacing.m,
    paddingBottom: spacing.l,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
  intro: {
    gap: spacing.xs,
  },
  // One short line, so that the flower comes first.
  title: {
    ...typography.paragraph,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  waveOver: {
    ...typography.row,
    textAlign: 'center',
    color: colors.text,
  },
  notes: {
    gap: spacing.xs,
  },
  note: {
    ...typography.paragraphSmall,
    color: colors.textSecondary,
  },
  pinned: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
  exits: {
    gap: spacing.xs,
  },
}));
