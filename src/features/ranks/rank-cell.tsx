import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { RankCell as Cell } from '@/domain/ranks';
import { rankCellText } from '@/features/ranks/labels';
import { RankEmblem } from '@/ui/rank-emblem';
import { SealMark } from '@/ui/seal-mark';
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

// The name stays short in the cell, with the seal mark after it; screen readers hear the year.
export function RankCell({ cell, seal }: { cell: Cell; seal: number | null }) {
  const { circleColors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const text = rankCellText(t, cell, seal);
  const unlocked = cell.state === 'unlocked' || cell.state === 'current';
  return (
    <View
      accessible
      accessibilityLabel={text.spokenLabel}
      style={[
        styles.cell,
        cell.state === 'current' && { borderColor: circleColors[cell.rank.circle] },
      ]}
    >
      <RankEmblem
        circle={cell.rank.circle}
        tier={cell.rank.tier}
        unlocked={unlocked}
        size={sizes.gridEmblem}
      />
      <View style={styles.title}>
        <Text style={[styles.name, styles[cell.state]]}>{text.name}</Text>
        {text.sealed && <SealMark />}
      </View>
      <Text style={styles.days}>{t('units.day', { count: cell.rank.threshold })}</Text>
    </View>
  );
}

// The outline is always drawn, transparent except on the current rank, so cells keep one size.
const useStyles = makeStyles(({ colors }) => ({
  cell: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.s,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.s,
    borderRadius: radii.card,
    borderWidth: sizes.currentRankOutline,
    borderColor: colors.surface,
    backgroundColor: colors.surface,
  },
  title: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: spacing.xs,
  },
  name: {
    ...typography.badgeName,
    textAlign: 'center',
  },
  days: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  // The name, by the state of the cell.
  unlocked: { color: colors.text },
  current: { color: colors.text },
  next: { color: colors.textSecondary },
  locked: { color: colors.muted },
}));
