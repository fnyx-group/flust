import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  addMonths,
  monthGrid,
  utcToLocal,
  type UtcOffsetAt,
  type Weekday,
} from '@/domain/local-time';
import { isDaySelectable, selectDay, type TimeBounds } from '@/domain/start-point';
import type { Timestamp } from '@/domain/time';
import type { ChangeTime } from '@/features/shared/time-picker/change-time';
import { formatFullDate, formatMonth, formatWeekdays } from '@/features/shared/time-picker/format';
import { IconButton } from '@/ui/icon-button';
import { NextMonthIcon, PreviousMonthIcon } from '@/ui/icons';
import { KeptView } from '@/ui/kept-view';
import { Pressable } from '@/ui/pressable';
import { fonts, maxFontScale, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type CalendarProps = {
  selected: Timestamp;
  bounds: TimeBounds;
  offsetAt: UtcOffsetAt;
  firstWeekday: Weekday;
  onSelect: (change: ChangeTime) => void;
};

type Month = { year: number; month: number };

export function Calendar({ selected, bounds, offsetAt, firstWeekday, onSelect }: CalendarProps) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const local = utcToLocal(selected, offsetAt);
  const selectedMonth = { year: local.year, month: local.month };
  const [visible, setVisible] = useState<Month>(selectedMonth);
  // When the steppers move the selection into another month, the calendar follows it; browsing
  // other months with the arrows is left alone until then.
  const [followed, setFollowed] = useState(monthIndex(selectedMonth));
  if (monthIndex(selectedMonth) !== followed) {
    setFollowed(monthIndex(selectedMonth));
    setVisible(selectedMonth);
  }
  const first = utcToLocal(bounds.min, offsetAt);
  const last = utcToLocal(bounds.max, offsetAt);
  const canGoBack = monthIndex(visible) > monthIndex(first);
  const canGoForward = monthIndex(visible) < monthIndex(last);
  const weeks = chunk(monthGrid(visible.year, visible.month, firstWeekday), 7);

  return (
    <View style={styles.calendar}>
      <View style={styles.header}>
        <IconButton
          variant="bare"
          icon={PreviousMonthIcon}
          accessibilityLabel={t('timePicker.previousMonth')}
          disabled={!canGoBack}
          onPress={() => setVisible(addMonths(visible, -1))}
        />
        <Text accessibilityRole="header" style={styles.month}>
          {formatMonth(language, visible.year, visible.month)}
        </Text>
        <IconButton
          variant="bare"
          icon={NextMonthIcon}
          accessibilityLabel={t('timePicker.nextMonth')}
          disabled={!canGoForward}
          onPress={() => setVisible(addMonths(visible, 1))}
        />
      </View>
      <View
        style={styles.week}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {formatWeekdays(language, firstWeekday).map((name, index) => (
          <Text key={index} style={styles.weekday}>
            {name}
          </Text>
        ))}
      </View>
      {weeks.map((week, row) => (
        <View key={row} style={styles.week}>
          {week.map((day, column) => {
            if (day === null) return <View key={column} style={styles.cell} />;
            const date = { ...visible, day };
            const isSelected =
              local.year === date.year && local.month === date.month && local.day === day;
            const enabled = isDaySelectable(date, offsetAt, bounds);
            return (
              <Pressable
                key={column}
                accessibilityRole="button"
                accessibilityLabel={formatFullDate(language, date)}
                accessibilityState={{ selected: isSelected, disabled: !enabled }}
                disabled={!enabled}
                onPress={() => onSelect((from) => selectDay(from, date, offsetAt, bounds))}
                style={styles.cell}
              >
                <KeptView style={[styles.day, isSelected && styles.selectedDay]}>
                  <Text
                    maxFontSizeMultiplier={maxFontScale.calendarDay}
                    style={[
                      styles.dayLabel,
                      !enabled && styles.disabledLabel,
                      isSelected && styles.selectedLabel,
                    ]}
                  >
                    {day}
                  </Text>
                </KeptView>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function monthIndex({ year, month }: Month): number {
  return year * 12 + month;
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, index * size + size),
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // Seven cells of 44 points need 308: a 360 point screen leaves 320 inside its padding, so the
  // card keeps only a thin side padding.
  calendar: {
    gap: spacing.xs,
    paddingVertical: spacing.m,
    paddingHorizontal: spacing.xxs,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.s,
    paddingHorizontal: spacing.s,
  },
  month: {
    ...typography.row,
    flex: 1,
    textAlign: 'center',
    color: colors.text,
  },
  week: {
    flexDirection: 'row',
  },
  weekday: {
    ...typography.label,
    color: colors.textSecondary,
    flex: 1,
    textAlign: 'center',
  },
  cell: {
    flex: 1,
    minHeight: sizes.calendarCell,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Grows with the text size instead of clipping the day number.
  day: {
    minWidth: sizes.calendarCell,
    minHeight: sizes.calendarCell,
    aspectRatio: 1,
    paddingHorizontal: spacing.xxs,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedDay: {
    backgroundColor: colors.accent,
  },
  dayLabel: {
    ...typography.calendarDay,
    color: colors.text,
  },
  disabledLabel: {
    color: colors.muted,
  },
  selectedLabel: {
    fontFamily: fonts.semiBold,
    color: colors.onAccent,
  },
}));
