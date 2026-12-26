import { Pressable, Text, View } from 'react-native';

import { CheckIcon } from '@/ui/icons/check-icon';
import { fonts, pressedOpacity, radii, sizes, spacing, tint, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type ChipItem<K extends string> = { key: K; label: string; selected: boolean };

type ChipListProps<K extends string> = {
  items: readonly ChipItem<K>[];
  onToggle: (key: K) => void;
  // The color of a selected chip: its outline, its check and a faint fill.
  color?: string;
};

// Chips select several options at once, so screen readers announce them as checkboxes. A check
// marks the selected ones, so the choice never relies on color alone.
export function ChipList<K extends string>({ items, onToggle, color }: ChipListProps<K>) {
  const { colors, tints } = useTheme();
  const styles = useStyles();
  const selectedColor = color ?? colors.accent;
  const selectedStyle = {
    borderColor: selectedColor,
    backgroundColor: tint(selectedColor, tints.chip),
  };
  return (
    <View style={styles.list}>
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.selected }}
          onPress={() => onToggle(item.key)}
          style={({ pressed }) => [
            styles.chip,
            item.selected && selectedStyle,
            pressed && styles.pressed,
          ]}
        >
          {item.selected && <CheckIcon color={selectedColor} size={18} />}
          <Text style={[styles.label, item.selected && styles.selectedLabel]}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  list: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.m,
  },
  chip: {
    minHeight: sizes.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    paddingHorizontal: spacing.chipHorizontal,
    paddingVertical: spacing.chipVertical,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  label: {
    ...typography.bodyLarge,
    flexShrink: 1,
    color: colors.textSecondary,
  },
  selectedLabel: {
    fontFamily: fonts.semiBold,
    color: colors.text,
  },
}));
