import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import type { RankId } from '@/domain/ranks';
import { streakStart } from '@/domain/streak';
import { ClockContext } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { CurrentRankCard } from '@/features/ranks/current-rank-card';
import { RankGrid } from '@/features/ranks/rank-grid';
import { WeekStrip } from '@/features/ranks/week-strip';
import { useSession } from '@/features/session/session-context';
import { ChartIcon } from '@/ui/icons/chart-icon';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScreenTitle } from '@/ui/screen-title';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

export function RanksScreen() {
  const { journey, unlockedRanks, announcedSeal } = useSession();
  // The tabs are only reachable once a journey exists.
  if (journey === null) return null;
  return <Ranks journey={journey} unlockedRanks={unlockedRanks} announcedSeal={announcedSeal} />;
}

type RanksProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
};

// The tab has its own clock, so that the time left to the first rank, the week strip and the grid
// stay current.
function Ranks({ journey, unlockedRanks, announcedSeal }: RanksProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const anchor = streakStart(journey);
  const clock = useMemo(() => createMinuteClock(anchor, nativeClockDeps), [anchor]);
  return (
    <Screen>
      <ClockContext value={clock}>
        <ScrollView
          titled
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <ScreenTitle>{t('tabs.ranks')}</ScreenTitle>
          <CurrentRankCard
            journey={journey}
            unlockedRanks={unlockedRanks}
            announcedSeal={announcedSeal}
          />
          <WeekStrip journey={journey} />
          <RowGroup>
            <NavRow
              label={t('statistics.open')}
              icon={{ icon: ChartIcon, color: colors.accent }}
              onPress={() => router.push('/statistics')}
            />
          </RowGroup>
          <Text style={styles.rule}>{t('ranks.screen.rule')}</Text>
          <RankGrid journey={journey} unlockedRanks={unlockedRanks} announcedSeal={announcedSeal} />
        </ScrollView>
      </ClockContext>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
  },
  rule: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
}));
