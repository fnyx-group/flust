import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { rankStanding, sameStanding, type RankId } from '@/domain/ranks';
import { useClock } from '@/features/clock/clock-context';
import { homeRankText } from '@/features/home/labels';
import { useRouter } from '@/features/navigation/use-router';
import { NavRow } from '@/ui/nav-row';
import { RankEmblem } from '@/ui/rank-emblem';
import { SealMark } from '@/ui/seal-mark';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type RankLineProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
};

// Ranks reached here are not stored: the unlock screen stores a rank when it shows it, so that
// unlocked and announced stay the same thing. Until then the total alone gives the right rank.
// With a rank, the standing only changes once a day, so ticks in between do not re-render.
export function RankLine({ journey, unlockedRanks, announcedSeal }: RankLineProps) {
  const { colors, circleColors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const standing = useClock(
    (now) => rankStanding(journey, unlockedRanks, now, announcedSeal),
    sameStanding,
  );
  const text = homeRankText(t, standing);
  const { circle, tier } = text.rank;
  return (
    <NavRow
      accessibilityLabel={text.spokenLabel}
      accessibilityHint={t('home.rank.hint')}
      mark={
        <View style={styles.emblem}>
          <RankEmblem
            circle={circle}
            tier={tier}
            unlocked={text.unlocked}
            size={sizes.rankLineEmblem}
          />
        </View>
      }
      onPress={() => router.navigate('/journey')}
    >
      <View style={styles.texts}>
        {/* The circle goes under the name when both no longer fit on one line. */}
        <View style={styles.names}>
          <View style={styles.title}>
            <Text style={styles.name}>{text.name}</Text>
            {text.sealed && <SealMark />}
          </View>
          <Text
            style={[
              styles.circle,
              { color: text.unlocked ? circleColors[circle] : colors.textSecondary },
            ]}
          >
            {text.circle}
          </Text>
        </View>
        <Text style={styles.detail}>{text.detail}</Text>
      </View>
    </NavRow>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // As wide as the icon of the row under it, so that their texts are aligned.
  emblem: {
    marginHorizontal: (sizes.icon - sizes.rankLineEmblem) / 2,
  },
  texts: {
    gap: spacing.xs,
  },
  names: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.m,
  },
  title: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  name: {
    ...typography.row,
    flexShrink: 1,
    color: colors.text,
  },
  circle: {
    ...typography.detail,
    flexShrink: 1,
  },
  detail: {
    ...typography.detail,
    color: colors.textSecondary,
  },
}));
