import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { controlOpacity } from '@/ui/control-opacity';
import { ExpandIcon, LeaveIcon, OpenIcon, PlusIcon, TrashIcon, type Icon } from '@/ui/icons';
import { pressedOpacity, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type NavRowProps = {
  // Read by screen readers. Defaults to the label and the value.
  accessibilityLabel?: string;
  accessibilityHint?: string;
  // A row that leaves the app is a link, and shows an arrow out instead of a chevron.
  accessibilityRole?: 'button' | 'link';
  icon?: Icon;
  // A drawing in the place of the icon.
  mark?: ReactNode;
  // A row that deletes something reads in the danger color.
  destructive?: boolean;
  // For a row that opens something under itself, whether it is open.
  expanded?: boolean;
  disabled?: boolean;
  onPress: () => void;
} & (
  | {
      label: string;
      value?: string;
      // A line under the label, which screen readers get as the hint.
      subtitle?: string;
      children?: never;
    }
  | { children: ReactNode; label?: never; subtitle?: never }
);

// A row of a RowGroup that opens another screen or a sheet: its label, or any content, an
// optional value, and a chevron. The value sits at the end of the label's line, and goes under the
// label when both do not fit on it, so that neither is squeezed into a narrow column.
export function NavRow({
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  icon: RowIcon,
  mark,
  destructive = false,
  expanded,
  disabled,
  onPress,
  ...content
}: NavRowProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const End = expanded === true ? ExpandIcon : OpenIcon;
  const spoken =
    accessibilityLabel ??
    (content.label === undefined
      ? undefined
      : [content.label, content.value].filter(Boolean).join(', '));
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={spoken}
      accessibilityHint={accessibilityHint ?? content.subtitle}
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, controlOpacity(pressed, disabled === true)]}
    >
      {RowIcon !== undefined && <RowIcon color={destructive ? colors.danger : colors.text} />}
      {mark}
      <View style={styles.content}>
        {content.label === undefined ? (
          content.children
        ) : (
          <View style={styles.texts}>
            <Text style={[styles.label, destructive && styles.destructive]}>{content.label}</Text>
            {content.value !== undefined && <Text style={styles.value}>{content.value}</Text>}
          </View>
        )}
        {content.subtitle !== undefined && <Text style={styles.value}>{content.subtitle}</Text>}
      </View>
      {accessibilityRole === 'link' ? (
        <LeaveIcon color={colors.textSecondary} size={sizes.chevron} />
      ) : (
        <End color={colors.textSecondary} size={sizes.chevron} />
      )}
    </Pressable>
  );
}

// The last row of a list, which adds an item to it, in the violet of text.
export function AddRow({
  label,
  onPress,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  accessibilityHint?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <PlusIcon color={colors.accentText} />
      <Text style={styles.add}>{label}</Text>
    </Pressable>
  );
}

// The row that deletes what the screen shows, after a confirmation, in the danger color.
export function DeleteRow({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, controlOpacity(pressed, disabled)]}
    >
      <TrashIcon color={colors.danger} />
      <Text style={[styles.label, styles.destructive]}>{label}</Text>
    </Pressable>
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
  content: {
    flex: 1,
    gap: spacing.xxs,
  },
  texts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.m,
  },
  label: {
    ...typography.row,
    flexShrink: 1,
    color: colors.text,
  },
  destructive: {
    color: colors.danger,
  },
  value: {
    ...typography.detail,
    flexShrink: 1,
    color: colors.textSecondary,
  },
  add: {
    ...typography.row,
    flex: 1,
    color: colors.accentText,
  },
}));
