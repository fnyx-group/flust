import { useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';

import { Pressable } from '@/ui/pressable';
import type { RadioOption } from '@/ui/radio-group';
import { segmentColumns } from '@/ui/segment-columns';
import { fonts, pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type SegmentedControlProps<K extends string> = {
  accessibilityLabel: string;
  options: readonly RadioOption<K>[];
  // Null until a first choice, when no answer must be suggested.
  selected: K | null;
  onSelect: (key: K) => void;
};

// Only one segment can be chosen, so screen readers announce the segments as radio buttons. The
// labels are measured on one line, offstage and in the bold of the chosen segment, and the
// segments go on as few rows as keep every label whole (segmentColumns).
export function SegmentedControl<K extends string>({
  accessibilityLabel,
  options,
  selected,
  onSelect,
}: SegmentedControlProps<K>) {
  const styles = useStyles();
  const [available, setAvailable] = useState<number | null>(null);
  const [labelWidths, setLabelWidths] = useState<Partial<Record<K, number>>>({});
  const widths = options.map((option) => labelWidths[option.key]);
  const columns =
    available === null || widths.some((width) => width === undefined)
      ? options.length
      : segmentColumns({
          count: options.length,
          available,
          gap: spacing.xs,
          widest:
            Math.ceil(Math.max(...widths.map((width) => width ?? 0))) +
            2 * (SEGMENT_PADDING + SEGMENT_BORDER),
        });
  const rows = chunks(options, columns);

  const measureLabel = (key: K) => (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setLabelWidths((previous) =>
      previous[key] === width ? previous : { ...previous, [key]: width },
    );
  };

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={styles.control}
      onLayout={(event) => setAvailable(event.nativeEvent.layout.width - 2 * spacing.xs)}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.offstage}
      >
        {options.map((option) => (
          <Text key={option.key} onLayout={measureLabel(option.key)} style={styles.measuredLabel}>
            {option.label}
          </Text>
        ))}
      </View>
      {rows.map((row) => (
        <View key={row.map((option) => option.key).join()} style={styles.row}>
          {row.map((option) => {
            const checked = option.key === selected;
            return (
              <Pressable
                key={option.key}
                accessibilityRole="radio"
                accessibilityState={{ checked }}
                hitSlop={SEGMENT_SLOP}
                onPress={() => onSelect(option.key)}
                style={({ pressed }) => [
                  styles.segment,
                  checked && styles.checkedSegment,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.label, checked && styles.checkedLabel]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    rows.push(items.slice(start, start + size));
  }
  return rows;
}

const SEGMENT_PADDING = spacing.s;
const SEGMENT_BORDER = 1;
// Brings the touch target to 48 points, inside the padding and the gaps of the control.
const SEGMENT_SLOP = { top: 2, bottom: 2 };

const useStyles = makeStyles(({ colors }) => ({
  control: {
    padding: spacing.xs,
    gap: spacing.xs,
    borderRadius: radii.segmentedControl,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  // Out of the flow, unseen and unreachable. Each label shrinks to its width on one line, up to
  // the control's.
  offstage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'flex-start',
    opacity: 0,
    pointerEvents: 'none',
  },
  segment: {
    flex: 1,
    minHeight: sizes.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SEGMENT_PADDING,
    paddingVertical: spacing.s,
    borderRadius: radii.segment,
    borderWidth: SEGMENT_BORDER,
    borderColor: 'transparent',
  },
  pressed: {
    opacity: pressedOpacity,
  },
  // The panel is close to the surface around it: the outline shows which segment is chosen.
  checkedSegment: {
    borderColor: colors.outline,
    backgroundColor: colors.panel,
  },
  label: {
    ...typography.segment,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  checkedLabel: {
    fontFamily: fonts.semiBold,
    color: colors.text,
  },
  measuredLabel: {
    ...typography.segment,
    fontFamily: fonts.semiBold,
  },
}));
