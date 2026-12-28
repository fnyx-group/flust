import { Text, View } from 'react-native';

import { CheckIcon } from '@/ui/icons';
import { Pressable } from '@/ui/pressable';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type ChipItem<K extends string> = { key: K; label: string; selected: boolean };

type ChipListProps<K extends string> = {
  items: readonly ChipItem<K>[];
  onToggle: (key: K) => void;
};

// Chips select several options at once, so screen readers announce them as checkboxes. A check
// marks the selected ones, so the choice never relies on color alone.
export function ChipList<K extends string>({ items, onToggle }: ChipListProps<K>) {
  const { colors } = useTheme();
  const styles = useStyles();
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
            item.selected && styles.selected,
            pressed && styles.pressed,
          ]}
        >
          {item.selected && <CheckIcon color={colors.checkOnText} size={sizes.iconSmall} />}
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
    gap: spacing.chipGap,
  },
  chip: {
    maxWidth: '100%',
    minHeight: sizes.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: spacing.chipHorizontal,
    paddingVertical: spacing.chipVertical,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  selected: {
    borderColor: colors.text,
    backgroundColor: colors.text,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  label: {
    ...typography.chip,
    flexShrink: 1,
    color: colors.text,
  },
  selectedLabel: {
    color: colors.background,
  },
}));
