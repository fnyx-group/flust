import { Pressable, Text } from 'react-native';

import { controlOpacity } from '@/ui/control-opacity';
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type ButtonProps = {
  label: string;
  onPress: () => void;
  // Danger and destructive are for actions that delete something: filled, or plain text.
  variant?: 'primary' | 'secondary' | 'plain' | 'danger' | 'destructive';
  disabled?: boolean;
  accessibilityHint?: string;
  // A button that leaves the app is a link.
  accessibilityRole?: 'button' | 'link';
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  accessibilityHint,
  accessibilityRole = 'button',
}: ButtonProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        CONTAINERS[variant].map((name) => styles[name]),
        controlOpacity(pressed, disabled),
      ]}
    >
      <Text style={[styles[LABELS[variant]], styles.label]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // A minimum height lets the label grow with large text instead of being clipped.
  filled: {
    minHeight: sizes.primaryButtonHeight,
    paddingVertical: spacing.m,
    paddingHorizontal: 20,
    borderRadius: radii.primaryButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: colors.button,
  },
  danger: {
    backgroundColor: colors.danger,
  },
  secondary: {
    minHeight: sizes.secondaryButtonHeight,
    paddingVertical: 10,
    paddingHorizontal: spacing.l,
    borderRadius: radii.secondaryButton,
    borderWidth: 1.5,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plain: {
    minHeight: sizes.secondaryButtonHeight,
    paddingVertical: 10,
    paddingHorizontal: spacing.l,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
  },
  primaryLabel: {
    ...typography.primaryButton,
    color: colors.onButton,
  },
  dangerLabel: {
    ...typography.primaryButton,
    color: colors.onDanger,
  },
  secondaryLabel: {
    ...typography.secondaryButton,
    color: colors.text,
  },
  plainLabel: {
    ...typography.secondaryButton,
    color: colors.textSecondary,
  },
  destructiveLabel: {
    ...typography.secondaryButton,
    color: colors.danger,
  },
}));

// The styles of each variant, by name: the sheet itself depends on the theme.
const CONTAINERS = {
  primary: ['filled', 'primary'],
  secondary: ['secondary'],
  plain: ['plain'],
  danger: ['filled', 'danger'],
  destructive: ['plain'],
} as const;
const LABELS = {
  primary: 'primaryLabel',
  secondary: 'secondaryLabel',
  plain: 'plainLabel',
  danger: 'dangerLabel',
  destructive: 'destructiveLabel',
} as const;
