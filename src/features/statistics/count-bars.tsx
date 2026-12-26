import { Text, View } from 'react-native';

import { fonts, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

export type CountBar = {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly spokenLabel: string;
};

// One row per entry: its label, its count, and a gold bar as long as the count against the
// largest one. Each row is read as one label; the bar is only drawn.
export function CountBars({ bars }: { bars: readonly CountBar[] }) {
  const styles = useStyles();
  const most = Math.max(1, ...bars.map((bar) => bar.count));
  return (
    <View style={styles.list}>
      {bars.map((bar) => (
        <View key={bar.key} accessible accessibilityLabel={bar.spokenLabel} style={styles.row}>
          <View style={styles.line}>
            <Text style={styles.label}>{bar.label}</Text>
            <Text style={styles.count}>{bar.count}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(bar.count / most) * 100}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  list: {
    gap: spacing.l,
  },
  row: {
    gap: spacing.s,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.m,
  },
  label: {
    ...typography.body,
    flexShrink: 1,
    color: colors.text,
  },
  count: {
    ...typography.calendarDay,
    fontFamily: fonts.numberSemiBold,
    color: colors.text,
  },
  track: {
    height: sizes.countBarHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.separator,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.pill,
    backgroundColor: colors.gold,
  },
}));
