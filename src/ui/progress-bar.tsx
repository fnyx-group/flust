import { View } from 'react-native';

import { spacing } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type ProgressBarProps = {
  current: number;
  total: number;
  accessibilityLabel: string;
};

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
      {Array.from({ length: total }, (_, index) => (
        <View key={index} style={[styles.segment, index < current && styles.done]} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  bar: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.s,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.separator,
  },
  done: {
    backgroundColor: colors.accent,
  },
}));
