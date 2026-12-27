import { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { rankGrid, rankProgress, RANKS, sealStanding, type RankId } from '@/domain/ranks';
import { streakStart, totalCleanDays } from '@/domain/streak';
import { ClockContext, useClock } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { useGoBack } from '@/features/navigation/use-go-back';
import { CircleRow } from '@/features/ranks/circle-row';
import { circleGroups, unlockedCountText, upcomingText } from '@/features/ranks/labels';
import { useSession } from '@/features/session/session-context';
import { BackHeader } from '@/ui/back-header';
import { RanksIcon } from '@/ui/icons';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { Tag } from '@/ui/tag';
import { spacing, typography } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

type CollectionProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
};

export function CollectionScreen() {
  const { journey, unlockedRanks, announcedSeal } = useSession();
  // The screen is only reachable once a journey exists.
  const anchor = journey === null ? 0 : streakStart(journey);
  const clock = useMemo(() => createMinuteClock(anchor, nativeClockDeps), [anchor]);
  if (journey === null) return null;
  return (
    <ClockContext value={clock}>
      <Collection journey={journey} unlockedRanks={unlockedRanks} announcedSeal={announcedSeal} />
    </ClockContext>
  );
}

// The selector returns the total, a number, so the screen re-renders once a day at most. Once every
// rank is unlocked, the current one, Ocean, carries its yearly seal.
function Collection({ journey, unlockedRanks, announcedSeal }: CollectionProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const goBack = useGoBack('/journey');
  const total = useClock((now) => totalCleanDays(journey, now));
  const progress = rankProgress(unlockedRanks, total);
  const seal = progress.next === null ? sealStanding(total, announcedSeal) : null;
  const upcoming = upcomingText(t, progress, seal);
  const secondary = { color: colors.textSecondary };
  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('ranks.collection.back')}
        onBack={goBack}
        title={t('ranks.collection.title')}
        intro
        action={
          <Tag
            icon={RanksIcon}
            label={unlockedCountText(t, progress.unlocked.length, RANKS.length)}
          />
        }
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[typography.paragraph, secondary]}>{t('ranks.collection.kept')}</Text>
        <RowGroup>
          {circleGroups(rankGrid(progress)).map(({ circle, cells }) => (
            <CircleRow key={circle} circle={circle} cells={cells} seal={seal?.year ?? null} />
          ))}
        </RowGroup>
        <Text accessibilityLabel={upcoming.spoken} style={[typography.detail, secondary]}>
          {upcoming.text}
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
  },
});
