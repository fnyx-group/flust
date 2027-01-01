import { useCallback, useMemo } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { localDayNumber } from '@/domain/local-time';
import {
  frequentMoments,
  frequentPlaces,
  heldUrges,
  riskyHours,
  type Ranking,
  type StatisticsFacts,
} from '@/domain/statistics';
import { streakStart } from '@/domain/streak';
import { ClockContext, useClock } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { useGoBack } from '@/features/navigation/use-go-back';
import { useKeptRead, type KeptRead } from '@/features/navigation/use-kept-read';
import { useSession } from '@/features/session/session-context';
import { deviceCalendar, deviceOffsetAt } from '@/features/shared/device-time';
import { placeLabel, riskMomentLabel } from '@/features/shared/preset-labels';
import { RefreshNotice } from '@/features/shared/refresh-notice';
import { CleanDaysCalendar } from '@/features/statistics/clean-days-calendar';
import { CountBars, type CountBar } from '@/features/statistics/count-bars';
import { Figures } from '@/features/statistics/figures';
import { heldText, leadingSlotText, slotText, spokenCount } from '@/features/statistics/labels';
import { ReminderSuggestionCard } from '@/features/statistics/reminder-suggestion-card';
import { StreakList } from '@/features/statistics/streak-list';
import { useStorage } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { radii, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

export function StatisticsScreen() {
  const { journey } = useSession();
  // The screen is only reachable once a journey exists.
  if (journey === null) return null;
  return <Statistics journey={journey} />;
}

// The calendar and the streaks come from the journey already loaded, so they show at once; the
// urges, contexts and hours wait for their read, and only they are replaced when it fails. The
// notice of a later read that fails is over the scroll, so it is in view wherever the scroll is.
function Statistics({ journey }: { journey: Journey }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const goBack = useGoBack('/journey');
  const { statistics } = useStorage();
  const { state, retry } = useKeptRead(useCallback(() => statistics.read(), [statistics]));
  const anchor = streakStart(journey);
  const clock = useMemo(() => createMinuteClock(anchor, nativeClockDeps), [anchor]);

  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('statistics.back')} title={t('statistics.title')} onBack={goBack} />
      <RefreshNotice
        failures={state.status === 'ready' ? state.refreshFailures : 0}
        message={t('statistics.refreshFailed')}
        retryLabel={t('statistics.retry')}
        onRetry={retry}
      />
      <ClockContext value={clock}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.section}>
            <SectionLabel>{t('statistics.calendar.label')}</SectionLabel>
            <CleanDaysCalendar journey={journey} />
          </View>
          <Figures journey={journey} />
          <StreakList journey={journey} />
          <Patterns state={state} retry={retry} />
        </ScrollView>
      </ClockContext>
    </Screen>
  );
}

// Urges, contexts and hours come from the same read: while it runs their places are empty, and when
// it fails one card says so, once, with a way to try again.
function Patterns({ state, retry }: { state: KeptRead<StatisticsFacts>; retry: () => void }) {
  const styles = useStyles();
  const { t } = useTranslation();
  if (state.status === 'failed') {
    return (
      <View style={styles.card}>
        <Text accessibilityLiveRegion="polite" style={styles.paragraph}>
          {t('statistics.failed')}
        </Text>
        <Button variant="plain" label={t('statistics.retry')} onPress={retry} />
      </View>
    );
  }
  const facts = state.status === 'ready' ? state.value : null;
  return (
    <>
      <View style={styles.section}>
        <SectionLabel>{t('statistics.held.label')}</SectionLabel>
        {facts !== null && <Held facts={facts} />}
      </View>
      <View style={styles.section}>
        <SectionLabel>{t('statistics.contexts.label')}</SectionLabel>
        <View style={styles.card}>{facts !== null && <Contexts facts={facts} />}</View>
      </View>
      <View style={styles.section}>
        <SectionLabel>{t('statistics.hours.label')}</SectionLabel>
        <View style={styles.card}>{facts !== null && <Hours facts={facts} />}</View>
      </View>
      {facts !== null && <ReminderSuggestionCard facts={facts} />}
    </>
  );
}

function Held({ facts }: { facts: StatisticsFacts }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const today = useClock((now) => localDayNumber(now, deviceOffsetAt));
  const held = heldUrges(facts, today, deviceOffsetAt);
  if (held.total === 0) return <Text style={styles.notEnough}>{heldText(t, held)}</Text>;
  return (
    <>
      <Text style={styles.paragraph}>{heldText(t, held)}</Text>
      <Text style={styles.caption}>{t('statistics.held.note')}</Text>
    </>
  );
}

function Contexts({ facts }: { facts: StatisticsFacts }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const moments = frequentMoments(facts);
  const places = frequentPlaces(facts);
  return (
    <>
      <Ranked ranking={moments} label={(id) => riskMomentLabel(t, id)} />
      <Text accessibilityRole="header" style={styles.subLabel}>
        {t('statistics.contexts.places')}
      </Text>
      <Ranked ranking={places} label={(id) => placeLabel(t, id)} />
    </>
  );
}

function Ranked<Id extends string>({
  ranking,
  label,
}: {
  ranking: Ranking<Id> | null;
  label: (id: Id) => string;
}) {
  const { t } = useTranslation();
  if (ranking === null) return <NotEnough />;
  const bars: CountBar[] = ranking.counts.map(({ id, count }) => ({
    key: id,
    label: label(id),
    count,
    spokenLabel: spokenCount(t, label(id), count),
  }));
  return <CountBars bars={bars} />;
}

function Hours({ facts }: { facts: StatisticsFacts }) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const hours = riskyHours(facts, deviceOffsetAt);
  if (hours === null) return <NotEnough />;
  const { hour12 } = deviceCalendar();
  const bars: CountBar[] = hours.slots.map((count, slot) => {
    const label = slotText(t, i18n.language, slot, hour12);
    return { key: String(slot), label, count, spokenLabel: spokenCount(t, label, count) };
  });
  return (
    <>
      {hours.leading !== null && (
        <Text style={styles.paragraph}>
          {leadingSlotText(t, i18n.language, hours.leading, hour12)}
        </Text>
      )}
      <CountBars bars={bars} />
      <Text style={styles.caption}>{t('statistics.hours.source')}</Text>
    </>
  );
}

function NotEnough() {
  const styles = useStyles();
  const { t } = useTranslation();
  return <Text style={styles.notEnough}>{t('statistics.notEnough')}</Text>;
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
  },
  section: {
    gap: spacing.m,
  },
  card: {
    gap: spacing.l,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.surface,
  },
  paragraph: {
    ...typography.paragraph,
    color: colors.text,
  },
  subLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginTop: spacing.s,
  },
  notEnough: {
    ...typography.body,
    color: colors.textSecondary,
  },
  caption: {
    ...typography.caption,
    color: colors.muted,
  },
}));
