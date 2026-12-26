import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import {
  rankGrid,
  rankProgress,
  sealStanding,
  type RankCell as Cell,
  type RankId,
} from '@/domain/ranks';
import { totalCleanDays } from '@/domain/streak';
import { useClock } from '@/features/clock/clock-context';
import { circleGroups } from '@/features/ranks/labels';
import { RankCell } from '@/features/ranks/rank-cell';
import { romanNumeral } from '@/features/shared/rank-labels';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

type RankGridProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
};

// With large text, a rank name such as "Illuminé" no longer fits a third of the screen.
const COLUMNS = 3;
const COLUMNS_LARGE_TEXT = 2;

// The ranks in one group per circle. The selector returns the total, a number, so the grid
// re-renders once a day at most. Once every rank is unlocked, the current one, Free soul, carries
// its yearly seal.
export function RankGrid({ journey, unlockedRanks, announcedSeal }: RankGridProps) {
  const { circleTextColors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const total = useClock((now) => totalCleanDays(journey, now));
  const columns = useLargeText() ? COLUMNS_LARGE_TEXT : COLUMNS;
  const progress = rankProgress(unlockedRanks, total);
  const seal = progress.next === null ? sealStanding(total, announcedSeal).year : null;
  const groups = circleGroups(rankGrid(progress));
  return (
    <View style={styles.groups}>
      {groups.map(({ circle, cells }) => (
        <View key={circle} style={styles.group}>
          <View accessibilityRole="header" accessible style={styles.header}>
            <Text style={[styles.headerText, styles.numeral]}>{romanNumeral(circle)}</Text>
            <Text style={[styles.headerText, { color: circleTextColors[circle] }]}>
              {t(`ranks.circles.${circle}`)}
            </Text>
          </View>
          {chunk(cells, columns).map((row) => (
            <View key={row[0]?.rank.id} style={styles.row}>
              {row.map((cell) => (
                <RankCell
                  key={cell.rank.id}
                  cell={cell}
                  seal={cell.state === 'current' ? seal : null}
                />
              ))}
              {/* Empty slots keep the cells of a short row at the width of a full one. */}
              {Array.from({ length: columns - row.length }, (_, index) => (
                <View key={`empty-${index}`} style={styles.empty} />
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function chunk(cells: readonly Cell[], size: number): Cell[][] {
  return Array.from({ length: Math.ceil(cells.length / size) }, (_, index) =>
    cells.slice(index * size, index * size + size),
  );
}

const useStyles = makeStyles(({ colors }) => ({
  groups: {
    gap: spacing.xl,
  },
  group: {
    gap: spacing.m,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.s,
  },
  headerText: {
    ...typography.sectionLabel,
    color: colors.textSecondary,
    fontSize: 16,
  },
  numeral: {
    color: colors.muted,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.s,
  },
  empty: {
    flex: 1,
  },
}));
