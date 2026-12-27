import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { lapseSummary, type LapseSummary } from '@/domain/lapse';
import type { RankId } from '@/domain/ranks';
import type { Timestamp } from '@/domain/time';
import { useClock } from '@/features/clock/clock-context';
import {
  endedStreakCard,
  keptRank,
  totalCard,
  type SummaryCardText,
} from '@/features/lapse/labels';
import { RankEmblem } from '@/ui/rank-emblem';
import { scaledType } from '@/ui/scaled-type';
import { maxFontScale, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

type LapseSummaryCardsProps = {
  // The journey before the lapse.
  journey: Journey;
  // Null for now.
  at: Timestamp | null;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
};

// Follows the clock, so a lapse logged now shows the streak it really ends even when the screen
// stays open a while. Nothing shows when the time cannot be used: the error says why on save.
export function LapseSummaryCards({
  journey,
  at,
  unlockedRanks,
  announcedSeal,
}: LapseSummaryCardsProps) {
  const summary = useClock((now) =>
    lapseSummary(journey, at ?? now, unlockedRanks, now, announcedSeal),
  );
  return summary.ok ? <SummaryCards summary={summary.value} /> : null;
}

// What the lapse keeps and what it ends, side by side. Never the record streak.
function SummaryCards({ summary }: { summary: LapseSummary }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const rank = keptRank(t, summary);
  const cards = [totalCard(t, summary), endedStreakCard(t, summary)] as const;
  // Side by side, the two numbers keep one size: that of the longest.
  const long = cards.some(({ value }) => value.length > SHORT_VALUE);
  const scale = useTextScale(long ? maxFontScale.lapseSummaryLong : maxFontScale.lapseSummary);
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Card text={cards[0]} scale={scale} kept />
        <Card text={cards[1]} scale={scale} />
      </View>
      {rank !== null && summary.rank !== null && (
        <View style={styles.rankCard}>
          <RankEmblem
            circle={summary.rank.circle}
            tier={summary.rank.tier}
            unlocked
            size={sizes.rankCardEmblem}
          />
          <Text accessibilityLabel={rank.spoken} style={styles.rank}>
            {rank.text}
          </Text>
        </View>
      )}
    </View>
  );
}

// "9999" or "3 h 05", but not "23 h 59".
const SHORT_VALUE = 6;

// The days kept read in the calm color, never in red: what stays is what matters here.
function Card({
  text,
  scale,
  kept = false,
}: {
  text: SummaryCardText;
  scale: number;
  kept?: boolean;
}) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel={text.spoken} style={styles.card}>
      <Text
        allowFontScaling={false}
        style={[scaledType(typography.summaryNumber, scale), styles.value, kept && styles.kept]}
      >
        {text.value}
      </Text>
      <Text style={styles.caption}>{text.caption}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    gap: spacing.m,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.m,
  },
  card: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.surface,
  },
  value: {
    color: colors.text,
  },
  kept: {
    color: colors.calm,
  },
  rankCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.accentSurface,
  },
  caption: {
    ...typography.body,
    color: colors.textSecondary,
  },
  rank: {
    ...typography.cardTitle,
    flexShrink: 1,
    color: colors.text,
  },
}));
