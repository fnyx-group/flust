import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { fonts, pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

export type RadioOption<K extends string> = { key: K; label: string };

type RadioGroupProps<K extends string> = {
  accessibilityLabel: string;
  options: readonly RadioOption<K>[];
  selected: K | null;
  onSelect: (key: K) => void;
  // A last choice that is not a fixed option, such as a text field, drawn as one more row.
  last?: ReactNode;
};

export function RadioGroup<K extends string>({
  accessibilityLabel,
  options,
  selected,
  onSelect,
  last,
}: RadioGroupProps<K>) {
  const styles = useStyles();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={styles.card}
    >
      {options.map((option, index) => {
        const checked = option.key === selected;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="radio"
            accessibilityState={{ checked }}
            onPress={() => onSelect(option.key)}
            style={({ pressed }) => [
              styles.row,
              index > 0 && styles.separated,
              pressed && styles.pressed,
            ]}
          >
            <RadioMark checked={checked} />
            <Text style={[styles.label, checked && styles.checkedLabel]}>{option.label}</Text>
          </Pressable>
        );
      })}
      {last !== undefined && <View style={styles.separated}>{last}</View>}
    </View>
  );
}

export function RadioMark({ checked }: { checked: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.mark, checked && styles.checkedMark]}>
      {checked && <View style={styles.dot} />}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    overflow: 'hidden',
  },
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
    paddingHorizontal: spacing.rowHorizontal,
    paddingVertical: spacing.rowVertical,
  },
  separated: {
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  label: {
    ...typography.bodyLarge,
    flex: 1,
    color: colors.text,
  },
  checkedLabel: {
    fontFamily: fonts.semiBold,
  },
  mark: {
    width: sizes.radio,
    height: sizes.radio,
    borderRadius: sizes.radio / 2,
    borderWidth: 2,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkedMark: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  dot: {
    width: sizes.radio / 3,
    height: sizes.radio / 3,
    borderRadius: sizes.radio / 6,
    backgroundColor: colors.onAccent,
  },
}));
