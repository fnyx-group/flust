import { StyleSheet, Text, View } from 'react-native';

import { controlOpacity } from '@/ui/control-opacity';
import type { Icon } from '@/ui/icons';
import { Pressable } from '@/ui/pressable';
import { fonts, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

type ButtonProps = {
  label: string;
  onPress: () => void;
  // Danger and destructive are for actions that delete something: filled, or plain text. Compact is
  // the main action of a header, beside its close button. Pill is what moves an exercise on, over the
  // main action of its screen, or writes to the trusted person from the urge screen.
  variant?: 'primary' | 'secondary' | 'plain' | 'danger' | 'destructive' | 'compact' | 'pill';
  // Fills a primary button, for a screen with a color of its own. It reads on the background, so the
  // label takes the color of the background.
  color?: string;
  // At the end of a button that shares, or that leaves the app: the label does not say it.
  icon?: Icon;
  disabled?: boolean;
  // See Pressable.
  comesAlone?: boolean;
  accessibilityHint?: string;
  // A button that leaves the app is a link.
  accessibilityRole?: 'button' | 'link';
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  color,
  icon: ButtonIcon,
  disabled = false,
  comesAlone,
  accessibilityHint,
  accessibilityRole = 'button',
}: ButtonProps) {
  const { colors, disabledOpacity } = useTheme();
  const styles = useStyles();
  // With large text, the label takes the room of the icon.
  const large = useLargeText();
  const shown = ButtonIcon !== undefined && !large;
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      comesAlone={comesAlone}
      onPress={onPress}
      style={({ pressed }) => [
        CONTAINERS[variant].map((name) => styles[name]),
        color !== undefined && { backgroundColor: color },
        shown && styles.besideIcon,
        controlOpacity(pressed, disabled, disabledOpacity),
      ]}
    >
      {shown && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.icon}
        >
          <ButtonIcon
            color={color === undefined ? colors[ICON_COLORS[variant]] : colors.background}
          />
        </View>
      )}
      <Text
        style={[
          styles[LABELS[variant]],
          styles.label,
          color !== undefined && { color: colors.background },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const BORDER = 1;

const useStyles = makeStyles(({ colors }) => ({
  // A minimum height lets the label grow with large text instead of being clipped.
  block: {
    minHeight: sizes.button,
    paddingVertical: spacing.m,
    paddingHorizontal: spacing.l,
    borderRadius: radii.button,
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
    borderWidth: BORDER,
    borderColor: colors.textSecondary,
  },
  plain: {
    minHeight: sizes.textButton,
    paddingVertical: 10,
    paddingHorizontal: spacing.l,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    minHeight: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.s,
    paddingHorizontal: spacing.l,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  pill: {
    paddingHorizontal: 20,
    backgroundColor: colors.surface,
  },
  // The same room on both sides keeps the label in the middle.
  besideIcon: {
    paddingHorizontal: sizes.buttonIconInset + sizes.icon + spacing.xs,
  },
  icon: {
    ...StyleSheet.absoluteFill,
    left: 'auto',
    right: sizes.buttonIconInset,
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
  primaryLabel: {
    ...typography.button,
    color: colors.onButton,
  },
  dangerLabel: {
    ...typography.button,
    color: colors.onDanger,
  },
  secondaryLabel: {
    ...typography.button,
    color: colors.text,
  },
  plainLabel: {
    ...typography.textButton,
    color: colors.text,
  },
  destructiveLabel: {
    ...typography.textButton,
    color: colors.danger,
  },
  compactLabel: {
    ...typography.textButton,
    fontFamily: fonts.semiBold,
    color: colors.onAccent,
  },
  pillLabel: {
    ...typography.textButton,
    fontFamily: fonts.semiBold,
    color: colors.text,
  },
}));

// The styles of each variant, by name: the sheet itself depends on the theme.
const CONTAINERS = {
  primary: ['block', 'primary'],
  secondary: ['block', 'secondary'],
  plain: ['plain'],
  danger: ['block', 'danger'],
  destructive: ['plain'],
  compact: ['compact'],
  pill: ['compact', 'pill'],
} as const;
const LABELS = {
  primary: 'primaryLabel',
  secondary: 'secondaryLabel',
  plain: 'plainLabel',
  danger: 'dangerLabel',
  destructive: 'destructiveLabel',
  compact: 'compactLabel',
  pill: 'pillLabel',
} as const;
const ICON_COLORS = {
  primary: 'onButton',
  secondary: 'text',
  plain: 'text',
  danger: 'onDanger',
  destructive: 'danger',
  compact: 'onAccent',
  pill: 'text',
} as const;
