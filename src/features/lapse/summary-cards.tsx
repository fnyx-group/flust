import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { lapseSummary, type LapseSummary } from '@/domain/lapse';
import type { RankId } from '@/domain/ranks';
import type { Timestamp } from '@/domain/time';
import { useClock } from '@/features/clock/clock-context';
import { endedStreakLine, keptRank, totalCard } from '@/features/lapse/labels';
import { Marker } from '@/ui/marker';
import { RankEmblem } from '@/ui/rank-emblem';
import { scaledType } from '@/ui/scaled-type';
import { maxFontScale, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';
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

// Four digits leave no room for the emblem beside them.
const DIGITS_BESIDE_EMBLEM = 3;

// What the lapse keeps, in one card, then the streak it ends, in one line. Never the record streak, and
// never a zero: on the first day there may be nothing to show.
function SummaryCards({ summary }: { summary: LapseSummary }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const scale = useTextScale(maxFontScale.lapseSummary);
  const large = useLargeText();
  const rank = keptRank(t, summary);
  const total = totalCard(t, summary);
  const ended = endedStreakLine(t, summary);
  if (total === null && rank === null && ended === null) return null;
  const stacked = large || (total !== null && total.value.length > DIGITS_BESIDE_EMBLEM);
  return (
    <View style={styles.container}>
      {(total !== null || rank !== null) && (
        <View style={styles.card}>
          <View style={stacked ? styles.column : styles.row}>
            {total !== null && (
              <View
                accessible
                accessibilityLabel={total.spoken}
                style={[styles.total, !stacked && styles.fill]}
              >
                <Marker color={colors.text}>{total.caption}</Marker>
                <Text
                  allowFontScaling={false}
                  style={[scaledType(typography.summaryNumber, scale), styles.value]}
                >
                  {total.value}
                </Text>
              </View>
            )}
            {summary.rank !== null && (
              <RankEmblem
                circle={summary.rank.circle}
                tier={summary.rank.tier}
                unlocked
                size={sizes.lapseEmblem}
              />
            )}
          </View>
          {rank !== null && (
            <Text accessibilityLabel={rank.spoken} style={styles.rank}>
              {rank.text}
            </Text>
          )}
        </View>
      )}
      {ended !== null && (
        <Text accessibilityLabel={ended.spoken} style={styles.ended}>
          {ended.text}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    gap: spacing.m,
  },
  card: {
    gap: spacing.m,
    padding: spacing.card,
    borderRadius: radii.card,
    backgroundColor: colors.accentSurface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
  },
  column: {
    alignItems: 'flex-start',
    gap: spacing.m,
  },
  total: {
    gap: spacing.xs,
  },
  fill: {
    flex: 1,
  },
  value: {
    color: colors.text,
  },
  rank: {
    ...typography.cardTitle,
    color: colors.text,
  },
  ended: {
    ...typography.bodyLarge,
    color: colors.textSecondary,
  },
}));
