import { useState, type ReactNode } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';

import { accessoryBeside } from '@/ui/accessory-fit';
import type { Icon } from '@/ui/icons';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type SwitchRowProps = {
  title: string;
  subtitle?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
  icon?: Icon;
  // Content between the text and the switch, such as the time of a reminder. It goes under the
  // text when the text would have no room left for its longest word (accessoryBeside).
  accessory?: ReactNode;
  // Content under the row, such as a notice.
  children?: ReactNode;
};

const TRACK_PADDING = 3;
const KNOB = sizes.switchHeight - 2 * TRACK_PADDING;

// A row of a RowGroup with a title, a subtitle and a switch. The text and the switch both toggle
// it, and screen readers get one switch element: the drawn switch is hidden from them. An
// accessory between them, such as a time chip, stays its own button, and moves under the text
// when large text leaves the text no room.
export function SwitchRow({
  title,
  subtitle,
  value,
  disabled = false,
  onChange,
  icon: RowIcon,
  accessory,
  children,
}: SwitchRowProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const hasAccessory = accessory !== undefined && accessory !== null && accessory !== false;
  const [row, setRow] = useState<number | null>(null);
  const [accessoryWidth, setAccessoryWidth] = useState<number | null>(null);
  const [wordWidths, setWordWidths] = useState<Record<string, number>>({});
  const words = [
    ...wordsOf(title).map((word) => ({ key: `title:${word}`, word, style: styles.title })),
    ...wordsOf(subtitle ?? '').map((word) => ({
      key: `subtitle:${word}`,
      word,
      style: styles.subtitle,
    })),
  ];
  const widths = words.map(({ key }) => wordWidths[key]);
  const beside =
    !hasAccessory ||
    row === null ||
    accessoryWidth === null ||
    widths.some((width) => width === undefined) ||
    accessoryBeside({
      row,
      others: RowIcon === undefined ? [sizes.switchWidth] : [sizes.icon, sizes.switchWidth],
      accessory: accessoryWidth,
      gap: spacing.rowGap,
      widestWord: Math.ceil(Math.max(...widths.map((width) => width ?? 0))),
    });

  const measureWord = (key: string) => (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setWordWidths((previous) =>
      previous[key] === width ? previous : { ...previous, [key]: width },
    );
  };
  const accessoryView = hasAccessory && (
    <View
      onLayout={(event) => setAccessoryWidth(event.nativeEvent.layout.width)}
      style={!beside && [styles.below, RowIcon !== undefined && styles.belowIcon]}
    >
      {accessory}
    </View>
  );

  return (
    <View style={styles.row}>
      {hasAccessory && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.offstage}
        >
          {words.map(({ key, word, style }) => (
            <Text key={key} onLayout={measureWord(key)} style={style}>
              {word}
            </Text>
          ))}
        </View>
      )}
      <View style={styles.main} onLayout={(event) => setRow(event.nativeEvent.layout.width)}>
        {RowIcon !== undefined && (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <RowIcon color={colors.text} />
          </View>
        )}
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={title}
          accessibilityHint={subtitle}
          accessibilityState={{ checked: value, disabled }}
          disabled={disabled}
          onPress={() => onChange(!value)}
          style={({ pressed }) => [styles.text, pressed && styles.pressed]}
        >
          <Text style={[styles.title, disabled && styles.disabled]}>{title}</Text>
          {subtitle !== undefined && <Text style={styles.subtitle}>{subtitle}</Text>}
        </Pressable>
        {beside && accessoryView}
        <Pressable
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          disabled={disabled}
          hitSlop={spacing.s}
          onPress={() => onChange(!value)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <View style={[styles.track, value && styles.trackOn, disabled && styles.trackDisabled]}>
            <View style={[styles.knob, value && styles.knobOn, disabled && styles.knobDisabled]} />
          </View>
        </Pressable>
      </View>
      {!beside && accessoryView}
      {children}
    </View>
  );
}

function wordsOf(text: string): string[] {
  return [...new Set(text.split(/\s+/).filter((word) => word.length > 0))];
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    minHeight: sizes.row,
    justifyContent: 'center',
    // The touch target keeps its 44 points inside the height of a row.
    paddingVertical: (sizes.row - sizes.touchTarget) / 2,
    gap: spacing.m,
  },
  main: {
    minHeight: sizes.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.rowGap,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  below: {
    alignSelf: 'flex-start',
  },
  // Under the text, past the icon.
  belowIcon: {
    marginLeft: sizes.icon + spacing.rowGap,
  },
  // Out of the flow, unseen and unreachable. Each word shrinks to its width on one line, up to the
  // row's.
  offstage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'flex-start',
    opacity: 0,
    pointerEvents: 'none',
  },
  text: {
    flex: 1,
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    gap: 3,
  },
  title: {
    ...typography.row,
    color: colors.text,
  },
  disabled: {
    color: colors.textSecondary,
  },
  subtitle: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  track: {
    width: sizes.switchWidth,
    height: sizes.switchHeight,
    borderRadius: radii.pill,
    padding: TRACK_PADDING,
    backgroundColor: colors.switchOff,
  },
  trackOn: {
    backgroundColor: colors.accent,
  },
  trackDisabled: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: radii.pill,
    backgroundColor: colors.switchKnob,
  },
  // The track of a disabled switch is faint, so its knob is the shape that shows.
  knobDisabled: {
    backgroundColor: colors.switchOff,
  },
  knobOn: {
    marginLeft: sizes.switchWidth - KNOB - 2 * TRACK_PADDING,
  },
}));
