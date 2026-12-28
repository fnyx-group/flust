import { Text } from 'react-native';

import { Pressable } from '@/ui/pressable';
import { ScrollView } from '@/ui/scroll-view';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type ActionChip<K extends string> = { key: K; label: string };

type ActionChipsProps<K extends string> = {
  chips: readonly ActionChip<K>[];
  onPress: (key: K) => void;
};

// Chips that each do something rather than select an option, so screen readers announce them as
// buttons. They scroll sideways on one line, and run to the edges of the screen.
export function ActionChips<K extends string>({ chips, onPress }: ActionChipsProps<K>) {
  const styles = useStyles();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      style={styles.scroll}
      contentContainerStyle={styles.list}
    >
      {chips.map((chip) => (
        <Pressable
          key={chip.key}
          accessibilityRole="button"
          onPress={() => onPress(chip.key)}
          style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
        >
          <Text style={styles.label}>{chip.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: {
    marginHorizontal: -spacing.screen,
  },
  list: {
    gap: spacing.chipGap,
    paddingHorizontal: spacing.screen,
  },
  chip: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.chipHorizontal,
    paddingVertical: spacing.chipVertical,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  label: {
    ...typography.chip,
    color: colors.text,
  },
}));
