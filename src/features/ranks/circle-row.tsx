import { Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { RankCell as Cell } from '@/domain/ranks';
import { collectionLayout } from '@/features/ranks/collection-layout';
import { circleRowText, type CircleGroup } from '@/features/ranks/labels';
import { RankCell } from '@/features/ranks/rank-cell';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type CircleRowProps = CircleGroup & { seal: number | null };

// A circle, how many of its ranks are unlocked, and its ranks, beside it or under it.
export function CircleRow({ circle, cells, seal }: CircleRowProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const layout = collectionLayout(width, fontScale);
  const { beside } = layout;
  const text = circleRowText(t, circle, cells);
  const cellOf = (cell: Cell) => (
    <RankCell key={cell.rank.id} cell={cell} seal={cell.state === 'current' ? seal : null} />
  );
  return (
    <View style={[styles.row, beside && styles.beside]}>
      <View
        accessible
        accessibilityRole="header"
        accessibilityLabel={text.spokenLabel}
        style={[styles.circle, beside && styles.circleBeside]}
      >
        <Text style={styles.name}>{text.name}</Text>
        <Text style={styles.count}>{text.count}</Text>
      </View>
      {layout.beside ? (
        <View style={styles.cells}>
          {cells.map((cell) => (
            <View key={cell.rank.id} style={{ width: layout.cell }}>
              {cellOf(cell)}
            </View>
          ))}
        </View>
      ) : (
        chunk(cells, layout.columns).map((line) => (
          <View key={line[0]?.rank.id} style={styles.cells}>
            {line.map(cellOf)}
            {/* Empty slots keep the cells of a short line at the width of a full one. */}
            {Array.from({ length: layout.columns - line.length }, (_, index) => (
              <View key={`empty-${index}`} style={styles.empty} />
            ))}
          </View>
        ))
      )}
    </View>
  );
}

function chunk(cells: readonly Cell[], size: number): Cell[][] {
  return Array.from({ length: Math.ceil(cells.length / size) }, (_, index) =>
    cells.slice(index * size, index * size + size),
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    gap: spacing.m,
    paddingVertical: spacing.m,
  },
  beside: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  circle: {
    gap: spacing.xs,
  },
  circleBeside: {
    flex: 1,
  },
  name: {
    ...typography.cardTitle,
    color: colors.text,
  },
  count: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  cells: {
    flexDirection: 'row',
  },
  empty: {
    flex: 1,
  },
}));
