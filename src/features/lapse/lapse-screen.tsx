import { useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Profile } from '@/data/profile-repository';
import type { Journey } from '@/domain/journey';
import { defaultEarlierLapse, lapseBounds } from '@/domain/lapse';
import { DEFAULT_PLAN, type Plan } from '@/domain/onboarding';
import {
  PLACE_IDS,
  RISK_MOMENT_IDS,
  toggleRiskMoment,
  type PlaceId,
  type RiskMomentId,
} from '@/domain/presets';
import { planTriggerOptions } from '@/domain/profile';
import { clampStart } from '@/domain/start-point';
import { streakStart } from '@/domain/streak';
import type { Timestamp } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { handedOffVisit } from '@/features/emergency/visit-handoff';
import { createLapseExit } from '@/features/lapse/lapse-exit';
import {
  recordLapse,
  RECORD_LAPSE_ERROR_MESSAGES,
  skippedAnswers,
  type LapseAnswers,
  type RecordLapseError,
} from '@/features/lapse/record-lapse';
import { LapseSummaryCards } from '@/features/lapse/summary-cards';
import { WhenField } from '@/features/lapse/when-field';
import { useRouter } from '@/features/navigation/use-router';
import { useSession } from '@/features/session/session-context';
import { PlanFields } from '@/features/shared/plan-fields';
import { placeLabel, riskMomentLabel } from '@/features/shared/preset-labels';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { useStorage } from '@/features/storage/storage-context';
import { Button } from '@/ui/button';
import { ChipList } from '@/ui/chip-list';
import { IconButton } from '@/ui/icon-button';
import { BackIcon, CheckIcon } from '@/ui/icons';
import { OptionSheet } from '@/ui/option-sheet';
import { KeyboardScreen, useFollowedScroll } from '@/ui/keyboard-screen';
import { ScreenTitle } from '@/ui/screen-title';
import { SectionLabel } from '@/ui/section-label';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

export function LapseScreen() {
  const { journey } = useSession();
  // The route is only reachable once a journey exists.
  if (journey === null) return null;
  return <Lapse journey={journey} />;
}

// Every question is optional. "Skip" and "Save" both log the lapse; skipping keeps only the time,
// and going back logs nothing. The screen closes only once the lapse is stored, and cannot be
// removed while it is being stored.
//
// The journey is the one from before the lapse, kept for the screen's whole life: the session
// gets the new one while the screen is still closing, and the cards must not show it.
function Lapse({ journey: initialJourney }: { journey: Journey }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const savedRouter = useRouter({ afterSave: true });
  const { t } = useTranslation();
  const storage = useStorage();
  const navigation = useNavigation();
  const { visit: visitKey } = useLocalSearchParams<{ visit?: string }>();
  const { unlockedRanks, announcedSeal, setLapses } = useSession();
  const [journey] = useState(initialJourney);
  const [exit] = useState(() => createLapseExit(handedOffVisit(visitKey)));
  const [clock] = useState(() => createMinuteClock(streakStart(journey), nativeClockDeps));
  const [now, setNow] = useState(() => Date.now());
  const [earlier, setEarlier] = useState<Timestamp | null>(null);
  const [lastEarlier, setLastEarlier] = useState<Timestamp | null>(null);
  const [place, setPlace] = useState<PlaceId | null>(null);
  const [context, setContext] = useState<readonly RiskMomentId[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [choosingPlace, setChoosingPlace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RecordLapseError | null>(null);
  // State updates land one render later, so a second tap in the same frame still sees busy false.
  const saving = useRef(false);
  const allowRemove = usePreventRemove(busy);
  const follow = useFollowedScroll(useReduceMotion() !== false);

  // The plan editor only shows once the stored plan is known: a plan shown in its place could be
  // saved over the real one.
  useEffect(() => {
    let active = true;
    void storage.profile.load().then((result) => {
      if (!active || !result.ok) return;
      setProfile(result.value);
      setPlan(result.value.plans[0] ?? DEFAULT_PLAN);
    });
    return () => {
      active = false;
    };
  }, [storage]);

  // Going back, or the removal that follows a save, which keeps the visit's first outcome. The
  // event comes after the cleanup, so unsubscribing waits.
  useEffect(() => {
    const unsubscribe = navigation.addListener('removed', () => exit.removed(Date.now()));
    return () => queueMicrotask(unsubscribe);
  }, [navigation, exit]);

  const bounds = lapseBounds(journey, now);
  const currentPlan = profile?.plans[0] ?? DEFAULT_PLAN;

  function chooseNow() {
    setError(null);
    setEarlier(null);
  }

  // Going back to "Earlier" restores the last time picked rather than starting over.
  function chooseEarlier() {
    setError(null);
    const current = Date.now();
    const currentBounds = lapseBounds(journey, current);
    setNow(current);
    if (currentBounds === null) return;
    setEarlier(
      lastEarlier === null
        ? defaultEarlierLapse(currentBounds)
        : clampStart(lastEarlier, currentBounds),
    );
  }

  function selectEarlier(at: Timestamp) {
    setError(null);
    setEarlier(at);
    setLastEarlier(at);
  }

  // Android reads the message through its live region; iOS has no live regions, so it is
  // announced there.
  function showError(failure: RecordLapseError) {
    setError(failure);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t(RECORD_LAPSE_ERROR_MESSAGES[failure]));
    }
  }

  async function save(answers: LapseAnswers) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    const result = await recordLapse(storage.lapses, journey, answers, Date.now());
    // busy drives usePreventRemove: it turns false in the same handler as allowRemove, so the
    // prop and the prevention state stay in sync. saving stays set, so no second save starts.
    if (result.ok) {
      const close = () => {
        setBusy(false);
        allowRemove();
        savedRouter.back();
      };
      exit.saved(result.value, Date.now(), { setLapses, close });
      return;
    }
    saving.current = false;
    setBusy(false);
    showError(result.error);
  }

  function saveAnswers() {
    void save({
      at: earlier,
      details: { place, context },
      plan: plan === null ? null : { current: currentPlan, adjusted: plan },
    });
  }

  return (
    <ClockContext value={clock}>
      <KeyboardScreen
        follow={follow}
        contentContainerStyle={styles.content}
        header={
          <View style={styles.header}>
            <IconButton
              accessibilityLabel={t('lapse.back')}
              icon={BackIcon}
              disabled={busy}
              onPress={() => router.back()}
            />
            <View style={styles.skip}>
              <Button
                variant="plain"
                label={t('lapse.skip')}
                disabled={busy}
                onPress={() => void save(skippedAnswers(earlier))}
              />
            </View>
          </View>
        }
        footer={
          <View style={styles.footer}>
            {error !== null && (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
                {t(RECORD_LAPSE_ERROR_MESSAGES[error])}
              </Text>
            )}
            <Button
              icon={CheckIcon}
              label={t('lapse.save')}
              onPress={saveAnswers}
              disabled={busy}
            />
          </View>
        }
        overlay={
          <OptionSheet
            visible={choosingPlace}
            title={t('lapse.whereTitle')}
            closeLabel={t('onboarding.close')}
            options={PLACE_IDS.map((id) => ({ key: id, label: placeLabel(t, id) }))}
            selected={place}
            onSelect={setPlace}
            onClose={() => setChoosingPlace(false)}
          />
        }
      >
        <ScreenTitle>{t('lapse.title')}</ScreenTitle>
        <LapseSummaryCards
          journey={journey}
          at={earlier}
          unlockedRanks={unlockedRanks}
          announcedSeal={announcedSeal}
        />
        <View style={styles.section}>
          <SectionLabel color={colors.text}>{t('lapse.whatHappened')}</SectionLabel>
          <WhenField
            earlier={earlier}
            bounds={bounds}
            onChooseNow={chooseNow}
            onChooseEarlier={chooseEarlier}
            onSelect={selectEarlier}
          />
          <View style={styles.field}>
            <View style={styles.labelLine}>
              <SectionLabel color={colors.text}>{t('lapse.context')}</SectionLabel>
              <Text style={styles.optional}>{t('lapse.notSet')}</Text>
            </View>
            <ChipList
              items={RISK_MOMENT_IDS.map((id) => ({
                key: id,
                label: riskMomentLabel(t, id),
                selected: context.includes(id),
              }))}
              onToggle={(id) => setContext(toggleRiskMoment(context, id))}
            />
          </View>
          <RowGroup>
            <NavRow
              label={t('lapse.where')}
              value={place === null ? t('lapse.notSet') : placeLabel(t, place)}
              accessibilityHint={t('lapse.whereHint')}
              onPress={() => setChoosingPlace(true)}
            />
          </RowGroup>
        </View>
        {profile !== null && plan !== null && (
          <View style={styles.section}>
            <SectionLabel color={colors.text}>{t('lapse.nextTime')}</SectionLabel>
            <PlanFields
              plan={plan}
              triggers={planTriggerOptions(profile.riskMoments, currentPlan.trigger)}
              onChange={setPlan}
            />
          </View>
        )}
      </KeyboardScreen>
    </ClockContext>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
  },
  // On two lines with large text, rather than past the edge.
  skip: {
    flexShrink: 1,
  },
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  section: {
    gap: spacing.l,
  },
  field: {
    gap: spacing.m,
  },
  labelLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: spacing.m,
  },
  optional: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
  error: {
    ...typography.body,
    textAlign: 'center',
    color: colors.text,
  },
}));
