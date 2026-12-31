import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { rankStanding, sameStanding, type RankId } from '@/domain/ranks';
import { useClock } from '@/features/clock/clock-context';
import { GraduatedBar } from '@/features/ranks/graduated-bar';
import { graduationOf } from '@/features/ranks/graduation';
import { currentRankText } from '@/features/ranks/labels';
import { journeySpacing, type JourneyHeights } from '@/features/ranks/journey-fit';
import { LargeEmblem } from '@/features/ranks/large-emblem';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { Title } from '@/ui/title';

type CurrentRankProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
  emblemSize: number;
  onHeight: (part: keyof JourneyHeights, height: number) => void;
};

// The rank, then what is left to the next one. Screen readers hear all of it as one label.
export function CurrentRank({
  journey,
  unlockedRanks,
  announcedSeal,
  emblemSize,
  onHeight,
}: CurrentRankProps) {
  const { colors, circleColors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const standing = useClock(
    (now) => rankStanding(journey, unlockedRanks, now, announcedSeal),
    sameStanding,
  );
  const text = currentRankText(t, standing);
  const color = circleColors[text.rank.circle];
  return (
    <View accessible accessibilityLabel={text.spokenLabel} style={styles.block}>
      <View style={styles.rank}>
        <LargeEmblem
          rank={text.rank}
          unlocked={text.unlocked}
          sealed={text.sealed}
          size={emblemSize}
        />
        <View onLayout={(event) => onHeight('name', event.nativeEvent.layout.height)}>
          <Title type="currentRankName" centered>
            {text.name}
          </Title>
        </View>
      </View>
      <View
        style={styles.progress}
        onLayout={(event) => onHeight('progress', event.nativeEvent.layout.height)}
      >
        <View style={styles.ends}>
          {text.total !== null && <Text style={styles.total}>{text.total}</Text>}
          <Text style={[styles.target, text.total === null && styles.alone]}>{text.target}</Text>
        </View>
        <GraduatedBar
          {...graduationOf(standing)}
          color={text.unlocked ? color : colors.textSecondary}
        />
        <Text style={styles.left}>{text.left}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  block: {
    gap: journeySpacing.blocks,
  },
  rank: {
    alignItems: 'center',
    gap: journeySpacing.underEmblem,
  },
  progress: {
    gap: spacing.s,
  },
  // The next threshold goes under the total when both no longer fit on one line.
  ends: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: spacing.m,
  },
  total: {
    ...typography.badgeName,
    color: colors.text,
  },
  target: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  // Still at the end of the bar.
  alone: {
    marginLeft: 'auto',
  },
  left: {
    ...typography.detail,
    color: colors.textSecondary,
  },
}));
