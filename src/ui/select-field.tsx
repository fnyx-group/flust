import { Text } from 'react-native';

import { ExpandIcon } from '@/ui/icons';
import { Pressable } from '@/ui/pressable';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type SelectFieldProps = {
  value: string;
  accessibilityLabel: string;
  accessibilityHint: string;
  onPress: () => void;
};

// Looks like a field, and opens a sheet of options.
export function SelectField({
  value,
  accessibilityLabel,
  accessibilityHint,
  onPress,
}: SelectFieldProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.field, pressed && styles.pressed]}
    >
      <Text style={styles.value}>{value}</Text>
      <ExpandIcon color={colors.text} size={sizes.chevron} />
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  field: {
    minHeight: sizes.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    paddingHorizontal: spacing.fieldHorizontal,
    paddingVertical: spacing.fieldVertical,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.outline,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  value: {
    ...typography.bodyLarge,
    flex: 1,
    color: colors.text,
  },
}));
