import { useNavigation } from 'expo-router';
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
import { flowerSize } from '@/features/emergency/breathing-drawing';
import { BreathingGuide } from '@/features/emergency/breathing-guide';
import { CountdownChip } from '@/features/emergency/countdown-chip';
import { KeepScreenOn } from '@/features/emergency/keep-screen-on';
import { readUrgeClock } from '@/features/emergency/open-urges';
import { PlansAndReasons } from '@/features/emergency/plans-and-reasons';
import {
  BusyAction,
  QuickActions,
  TalkAction,
  WriteAction,
} from '@/features/emergency/quick-actions';
import { startUrgeVisit, type UrgeVisit } from '@/features/emergency/urge-visit';
import { useGivesWay } from '@/features/emergency/use-gives-way';
import { usePlansHidden } from '@/features/emergency/use-plans-hidden';
import { useRhythm } from '@/features/emergency/use-rhythm';
import { handOffVisit } from '@/features/emergency/visit-handoff';
import { Exercises } from '@/features/exercises/exercises';
import { announce } from '@/features/filter/use-announce-change';
import { useRouter } from '@/features/navigation/use-router';
import { useStorage } from '@/features/storage/storage-context';
import { reachablePerson, useTrustedPerson } from '@/features/trusted-person/use-trusted-person';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { CloseIcon } from '@/ui/icons';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { maxFontScale, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { Title } from '@/ui/title';
import { useLargeText } from '@/ui/use-large-text';
import { useTextScale } from '@/ui/use-text-scale';

// The least height, inside the padding of the screen, for four pinned controls.
const LEAST_FOR_QUICK_ACTIONS = 480;

type Texts = Pick<Profile, 'plans' | 'reasons'>;

const NO_TEXTS: Texts = { plans: [], reasons: [] };

// Dark in every theme, for a moment that often comes in the evening.
export function EmergencyScreen() {
  return (
    <NightScreen>
      <Emergency />
    </NightScreen>
  );
}

// The countdown runs on the time elapsed since the screen opened, read on each tick of a one-second
// clock that follows a monotonic time (see createElapsedClock), so a call, the app in the background
// or a change of the phone's time never breaks it. The breathing has a clock of the same kind, which
// starts again with each rhythm. The plans, the reasons and the trusted person are read in the
// background and appear when they are ready: nothing else here waits on storage.
function Emergency() {
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const storage = useStorage();
  const navigation = useNavigation();
  const [openedAt] = useState(() => Date.now());
  const [openedAtOnUrgeClock] = useState(readUrgeClock);
  useGivesWay(openedAtOnUrgeClock);
  const [clock] = useState(() => createElapsedClock(nativeElapsedClockDeps));
  // Null until they are read, so that the trusted person never comes first and is then pushed down.
  const [texts, setTexts] = useState<Texts | null>(null);
  const person = reachablePerson(useTrustedPerson(storage.trustedPerson).state);
  const { rhythm, choose } = useRhythm(storage.settings);
  const { hidden, hide } = usePlansHidden(storage.settings);
  // The exercises take the place of the breathing: the visit and the countdown go on.
  const [busy, setBusy] = useState(false);
  const [saidOver, setSaidOver] = useState(false);
  const visit = useRef<UrgeVisit | null>(null);
  // Set once the lapse screen has taken the visit over: it ends the visit from then on.
  const handedOff = useRef(false);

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
      if (active) setTexts(result.ok ? result.value : NO_TEXTS);
    });
    return () => {
      active = false;
    };
  }, [storage]);

  function held() {
    // Not after the other exit, tapped just before: the lapse screen then ends the visit.
    // The visit ends here, whatever becomes of the screen that opens.
    if (router.replace('/held')) void visit.current?.finish('held', Date.now());
  }

  // The visit ends on the lapse screen: as a lapse once it is saved, as closed if the user goes
  // back without saving.
  function lapse() {
    const current = visit.current;
    if (current === null) {
      router.replace('/lapse');
      return;
    }
    const params = { visit: handOffVisit(current) };
    if (router.replace({ pathname: '/lapse', params })) handedOff.current = true;
  }

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const large = useLargeText();
  const textScale = useTextScale(maxFontScale.breathingPhase);
  const inside = height - Math.max(spacing.screenTop, insets.top) - insets.bottom - spacing.screen;

  // With large text or on a low screen, the exits alone stay in place. The help then goes over the
  // flower, where it is whole without scrolling (test/breathing-fit.test.ts), and the two others
  // under it.
  const pinsQuickActions = !large && inside >= LEAST_FOR_QUICK_ACTIONS;

  // Both open over this screen, which stays open with its visit and its countdown running. Opening
  // the help is not recorded.
  const write = () => router.push('/note');
  const talk = () => router.push('/help');
  // While the person is hidden, nothing says that there is one.
  const saysPerson = person !== null && hidden === false;
  const talkHint = t(
    saysPerson ? 'emergency.darkThoughtsPersonHint' : 'emergency.darkThoughtsHint',
  );

  // The list and the exercises say their own titles. This one is read before the breathing comes back
  // and says its rhythm.
  const breathe = () => {
    announce(t('emergency.title'), true);
    setBusy(false);
  };

  if (busy) {
    return (
      <Screen bottomInset>
        <ClockContext value={clock}>
          <KeepScreenOn />
          <Exercises onBack={breathe} onHeld={held} onTalk={talk} talkHint={talkHint} />
        </ClockContext>
      </Screen>
    );
  }

  return (
    <Screen bottomInset>
      <ClockContext value={clock}>
        <KeepScreenOn />
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <IconButton
              accessibilityLabel={t('emergency.close')}
              icon={CloseIcon}
              onPress={() => router.back()}
            />
            <CountdownChip />
          </View>
          <View style={styles.intro}>
            <Title type="heading" centered>
              {t('emergency.title')}
            </Title>
            <WaveOver said={saidOver} onSaid={setSaidOver} />
          </View>
          {!pinsQuickActions && (
            <View style={styles.talk}>
              <TalkAction onTalk={talk} talkHint={talkHint} />
            </View>
          )}
          <BreathingGuide
            size={flowerSize(width, inside, textScale)}
            rhythm={rhythm}
            onChoose={choose}
          />
          <View style={styles.after}>
            {!pinsQuickActions && (
              <View style={styles.under}>
                <BusyAction onBusy={() => setBusy(true)} />
                <WriteAction onWrite={write} />
              </View>
            )}
            {hidden !== null && texts !== null && (
              <PlansAndReasons
                plans={texts.plans}
                reasons={texts.reasons}
                person={person}
                hidden={hidden}
                onHide={hide}
              />
            )}
            <Text style={styles.note}>{t('emergency.subtitle')}</Text>
          </View>
        </ScrollView>
        <View style={styles.pinned}>
          {pinsQuickActions && (
            <QuickActions
              onBusy={() => setBusy(true)}
              onWrite={write}
              onTalk={talk}
              talkHint={talkHint}
            />
          )}
          <View style={styles.exits}>
            <Button label={t('emergency.held')} onPress={held} />
            <Button variant="plain" label={t('emergency.lapse')} onPress={lapse} />
          </View>
        </View>
      </ClockContext>
    </Screen>
  );
}

function isWaveOver(elapsed: number): boolean {
  return countdownMs(elapsed) === 0;
}

type WaveOverProps = { said: boolean; onSaid: (said: true) => void };

// Shown once the countdown reaches zero, and announced once in the visit: not again each time the
// breathing comes back after an exercise.
function WaveOver({ said, onSaid }: WaveOverProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const over = useClock(isWaveOver);
  const text = t('emergency.waveOver');
  const [silent] = useState(said);

  useEffect(() => {
    if (!over || silent) return;
    onSaid(true);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  }, [over, onSaid, silent, text]);

  if (!over) return null;
  return (
    <Text accessibilityLiveRegion={silent ? 'none' : 'polite'} style={styles.waveOver}>
      {text}
    </Text>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: {
    flex: 1,
  },
  content: {
    paddingBottom: spacing.l,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
  // The buttons over the title and under it bring their own room, which the flower needs on a low
  // screen.
  intro: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  waveOver: {
    ...typography.row,
    textAlign: 'center',
    color: colors.text,
  },
  talk: {
    marginTop: spacing.m,
  },
  after: {
    gap: spacing.m,
    marginTop: spacing.m,
  },
  // Side by side, or one over the other when the text is too large for that.
  under: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.s,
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
