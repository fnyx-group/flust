import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { RankCell as Cell } from '@/domain/ranks';
import { collectionColumns } from '@/features/ranks/collection-columns';
import type { CircleGroup } from '@/features/ranks/labels';
import { RankCell } from '@/features/ranks/rank-cell';
import { spacing } from '@/ui/theme';

// The ranks of one color, on their own lines.
export function CircleRow({ cells, seal }: Pick<CircleGroup, 'cells'> & { seal: number | null }) {
  const columns = collectionColumns(useWindowDimensions().fontScale);
  return (
    <View style={styles.row}>
      {chunk(cells, columns).map((line) => (
        <View key={line[0]?.rank.id} style={styles.cells}>
          {line.map((cell) => (
            <RankCell
              key={cell.rank.id}
              cell={cell}
              seal={cell.state === 'current' ? seal : null}
            />
          ))}
          {/* Empty slots keep the cells of a short line at the width of a full one. */}
          {Array.from({ length: columns - line.length }, (_, index) => (
            <View key={`empty-${index}`} style={styles.empty} />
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

const styles = StyleSheet.create({
  row: {
    gap: spacing.m,
    paddingVertical: spacing.m,
  },
  cells: {
    flexDirection: 'row',
  },
  empty: {
    flex: 1,
  },
});
