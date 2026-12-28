import { Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { rankStanding, sameStanding, type RankId } from '@/domain/ranks';
import { useClock } from '@/features/clock/clock-context';
import { GraduatedBar } from '@/features/ranks/graduated-bar';
import { graduationOf } from '@/features/ranks/graduation';
import { currentRankText } from '@/features/ranks/labels';
import { LargeEmblem } from '@/features/ranks/large-emblem';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { Title } from '@/ui/title';

// The most of the screen's height that the emblem takes.
const HEIGHT_SHARE = 0.25;

type CurrentRankProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
};

// The rank, then what is left to the next one. Screen readers hear all of it as one label.
export function CurrentRank({ journey, unlockedRanks, announcedSeal }: CurrentRankProps) {
  const { colors, circleColors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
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
          size={Math.round(Math.min(sizes.currentRankEmblem, height * HEIGHT_SHARE))}
        />
        <Text style={[styles.circle, text.unlocked && { color }]}>{text.circle}</Text>
        <Title type="currentRankName" centered>
          {text.name}
        </Title>
      </View>
      <View style={styles.progress}>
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
    gap: spacing.xl,
  },
  rank: {
    alignItems: 'center',
    gap: spacing.s,
  },
  circle: {
    ...typography.sectionLabel,
    textAlign: 'center',
    color: colors.textSecondary,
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
