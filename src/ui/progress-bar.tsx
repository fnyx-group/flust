import { Text, View } from 'react-native';

import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type ProgressBarProps = {
  current: number;
  total: number;
  accessibilityLabel: string;
};

// A segment for each step, then the step in figures. Screen readers get one element, which says it
// in words.
export function ProgressBar({ current, total, accessibilityLabel }: ProgressBarProps) {
  const styles = useStyles();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: total, now: current }}
      style={styles.bar}
    >
      <View style={styles.segments}>
        {Array.from({ length: total }, (_, index) => (
          <View key={index} style={[styles.segment, index < current && styles.done]} />
        ))}
      </View>
      <Text style={styles.count}>{[current, total].join(' / ')}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  bar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
  },
  segments: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  segment: {
    flex: 1,
    maxWidth: 26,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.separator,
  },
  done: {
    backgroundColor: colors.text,
  },
  count: {
    ...typography.marker,
    color: colors.text,
  },
}));
