import { useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { RANKS, type RankId } from '@/domain/ranks';
import { streakStart } from '@/domain/streak';
import { ClockContext } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { useRouter } from '@/features/navigation/use-router';
import { CurrentRank } from '@/features/ranks/current-rank';
import {
  currentRankEmblemMax,
  fitCurrentRank,
  journeySpacing,
  type JourneyHeights,
} from '@/features/ranks/journey-fit';
import { WeekStrip } from '@/features/ranks/week-strip';
import { useSession } from '@/features/session/session-context';
import { useHeights, type Heights } from '@/features/shared/use-heights';
import { IconButton } from '@/ui/icon-button';
import { CalendarIcon } from '@/ui/icons';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScreenTitle } from '@/ui/screen-title';
import { ScrollView } from '@/ui/scroll-view';
import { sizes, spacing, typography } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

export function JourneyScreen() {
  const { journey, unlockedRanks, announcedSeal } = useSession();
  // The tabs are only reachable once a journey exists.
  if (journey === null) return null;
  return (
    <JourneyTab journey={journey} unlockedRanks={unlockedRanks} announcedSeal={announcedSeal} />
  );
}

type JourneyTabProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
};

// The tab has its own clock, so that the time left to the first rank and the week strip stay
// current.
function JourneyTab({ journey, unlockedRanks, announcedSeal }: JourneyTabProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const anchor = streakStart(journey);
  const clock = useMemo(() => createMinuteClock(anchor, nativeClockDeps), [anchor]);
  const { height: windowHeight } = useWindowDimensions();
  const { heights: measured, record, measure } = useHeights<MeasuredPart>();
  const emblemSize = fitOf(measured, windowHeight);
  const openStatistics = () => router.push('/statistics');
  return (
    <Screen style={styles.screen}>
      <ClockContext value={clock}>
        <ScrollView
          onLayout={measure('available')}
          // Unseen for its first layout, so that the emblem does not change size in view.
          contentContainerStyle={[styles.content, emblemSize === null && styles.unseen]}
        >
          <View style={styles.header} onLayout={measure('header')}>
            <ScreenTitle beside={sizes.iconButton + spacing.l}>{t('tabs.journey')}</ScreenTitle>
            {/* The calendar is at the top of the statistics. */}
            <IconButton
              variant="end"
              accessibilityLabel={t('statistics.calendar.open')}
              icon={CalendarIcon}
              onPress={openStatistics}
            />
          </View>
          <CurrentRank
            journey={journey}
            unlockedRanks={unlockedRanks}
            announcedSeal={announcedSeal}
            emblemSize={emblemSize ?? currentRankEmblemMax(windowHeight)}
            onHeight={record}
          />
          <View onLayout={measure('week')}>
            <WeekStrip journey={journey} />
          </View>
          <View onLayout={measure('rows')}>
            <RowGroup>
              <NavRow
                label={t('ranks.collection.open', { count: RANKS.length })}
                onPress={() => router.push('/ranks')}
              />
              <NavRow label={t('statistics.title')} onPress={openStatistics} />
              <NavRow label={t('moment.title')} onPress={() => router.push('/moment')} />
              <NavRow label={t('reads.title')} onPress={() => router.push('/reads')} />
            </RowGroup>
          </View>
          <Text style={[typography.paragraph, { color: colors.textSecondary }]}>
            {t('ranks.screen.rule')}
          </Text>
        </ScrollView>
      </ClockContext>
    </Screen>
  );
}

type MeasuredPart = 'available' | keyof JourneyHeights;

type Measured = Heights<MeasuredPart>;

// null until every part has been measured once.
function fitOf(measured: Measured, windowHeight: number): number | null {
  const { available, header, name, progress, week, rows } = measured;
  if (
    available === undefined ||
    header === undefined ||
    name === undefined ||
    progress === undefined ||
    week === undefined ||
    rows === undefined
  ) {
    return null;
  }
  const heights = { header, name, progress, week, rows };
  return fitCurrentRank({ available, windowHeight, heights });
}

const styles = StyleSheet.create({
  // The content scrolls right up to the tab bar: a row cut there shows that there is more.
  screen: {
    paddingBottom: 0,
  },
  content: {
    gap: journeySpacing.blocks,
    paddingBottom: spacing.screen,
  },
  unseen: {
    opacity: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
});
