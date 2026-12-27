import { Pressable, Text, View } from 'react-native';

import { ChoiceMark } from '@/ui/choice';
import type { RadioOption } from '@/ui/radio-group';
import { RowGroup } from '@/ui/row-group';
import { pressedOpacity, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type RadioRowsProps<K extends string> = {
  accessibilityLabel: string;
  options: readonly RadioOption<K>[];
  // Null when the choice in force is not known.
  selected: K | null;
  onSelect: (key: K) => void;
};

// One choice among a few, between lines like the other rows of a setting. RadioGroup shows the same
// choice as cards, for a question of its own.
export function RadioRows<K extends string>({
  accessibilityLabel,
  options,
  selected,
  onSelect,
}: RadioRowsProps<K>) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      <RowGroup>
        {options.map(({ key, label, icon: RowIcon }) => (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ checked: key === selected }}
            onPress={() => onSelect(key)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            {RowIcon !== undefined && <RowIcon color={colors.text} />}
            <Text style={styles.label}>{label}</Text>
            <ChoiceMark checked={key === selected} outlined />
          </Pressable>
        ))}
      </RowGroup>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.rowGap,
    paddingVertical: spacing.rowVertical,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  label: {
    ...typography.row,
    flex: 1,
    color: colors.text,
  },
}));
