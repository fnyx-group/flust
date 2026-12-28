import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { addMonths, localDayNumber } from '@/domain/local-time';
import {
  calendarMonth,
  calendarMonths,
  type CalendarDay,
  type CalendarDayStatus,
  type YearMonth,
} from '@/domain/statistics';
import { useClock } from '@/features/clock/clock-context';
import { deviceCalendar, deviceOffsetAt } from '@/features/shared/device-time';
import { formatMonth, formatWeekdays } from '@/features/shared/time-picker/format';
import { monthCountText, spokenDay } from '@/features/statistics/labels';
import { IconButton } from '@/ui/icon-button';
import { NextMonthIcon, PreviousMonthIcon } from '@/ui/icons';
import { KeptView } from '@/ui/kept-view';
import { fonts, maxFontScale, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// One month at a time, from the month the journey started to the current one. The current month
// shows first; a month left behind by midnight is followed unless another one was chosen.
export function CleanDaysCalendar({ journey }: { journey: Journey }) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const today = useClock((now) => localDayNumber(now, deviceOffsetAt));
  const { first, last } = calendarMonths(journey, today, deviceOffsetAt);
  const [chosen, setChosen] = useState<YearMonth | null>(null);
  const visible = clamp(chosen ?? last, first, last);
  const { firstWeekday } = deviceCalendar();
  const month = calendarMonth(journey, visible, firstWeekday, today, deviceOffsetAt);
  const weeks = chunk(month.cells, 7);
  const count = monthCountText(t, language, month.cleanDays, visible);

  // Back on the current month, the calendar follows it again across midnight.
  function choose(next: YearMonth) {
    setChosen(index(next) >= index(last) ? null : next);
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <IconButton
          variant="bare"
          icon={PreviousMonthIcon}
          accessibilityLabel={t('statistics.calendar.previous')}
          disabled={index(visible) <= index(first)}
          onPress={() => choose(addMonths(visible, -1))}
        />
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.month}>
          {formatMonth(language, visible.year, visible.month)}
        </Text>
        <IconButton
          variant="bare"
          icon={NextMonthIcon}
          accessibilityLabel={t('statistics.calendar.next')}
          disabled={index(visible) >= index(last)}
          onPress={() => choose(addMonths(visible, 1))}
        />
      </View>
      <View
        style={styles.week}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {formatWeekdays(language, firstWeekday).map((name, column) => (
          <Text key={column} style={styles.weekday}>
            {name}
          </Text>
        ))}
      </View>
      {weeks.map((week, row) => (
        <View key={row} style={styles.week}>
          {week.map((cell, column) =>
            cell === null ? (
              <View key={column} style={styles.cell} />
            ) : (
              <Day key={column} cell={cell} label={spokenDay(t, language, cell)} />
            ),
          )}
        </View>
      ))}
      {count !== null && <Text style={styles.count}>{count}</Text>}
    </View>
  );
}

function Day({ cell, label }: { cell: CalendarDay; label: string }) {
  const styles = useStyles();
  const dot = DOT_STYLES[cell.status];
  const date = DATE_STYLES[cell.status];
  return (
    <View accessible accessibilityLabel={label} style={styles.cell}>
      <KeptView style={[styles.dot, dot && styles[dot]]}>
        <Text
          maxFontSizeMultiplier={maxFontScale.calendarDay}
          style={[styles.date, date && styles[date]]}
        >
          {cell.date}
        </Text>
      </KeptView>
    </View>
  );
}

function index({ year, month }: YearMonth): number {
  return year * 12 + month;
}

function clamp(month: YearMonth, first: YearMonth, last: YearMonth): YearMonth {
  if (index(month) < index(first)) return first;
  if (index(month) > index(last)) return last;
  return month;
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, start) =>
    items.slice(start * size, start * size + size),
  );
}

// Close to the week strip: a clean day is filled, today a bright ring, a day with a lapse a grey
// ring. Days before the start and to come are only dimmed, so a whole month stays easy to read.
// No red and no cross.
const useStyles = makeStyles(({ colors }) => ({
  // Seven cells of 44 points need 308: a 360 point screen leaves 320 inside its padding, so the
  // card keeps only a thin side padding, as the date picker does.
  card: {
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
  // Grows with the text size instead of clipping the date.
  dot: {
    minWidth: sizes.calendarDot,
    minHeight: sizes.calendarDot,
    aspectRatio: 1,
    paddingHorizontal: spacing.xxs,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clean: {
    backgroundColor: colors.accent,
  },
  // A ring already keeps the date off its edge: with the padding too, two digits no longer fit on a
  // small screen with large text.
  today: {
    paddingHorizontal: 0,
    borderWidth: sizes.weekDayToday,
    borderColor: colors.text,
  },
  lapse: {
    paddingHorizontal: 0,
    borderWidth: sizes.weekDayRing,
    borderColor: colors.outline,
  },
  date: {
    ...typography.calendarDay,
    color: colors.text,
  },
  cleanDate: {
    fontFamily: fonts.semiBold,
    color: colors.onAccent,
  },
  lapseDate: {
    color: colors.textSecondary,
  },
  mutedDate: {
    color: colors.muted,
  },
  count: {
    ...typography.body,
    marginTop: spacing.s,
    paddingHorizontal: spacing.l,
    color: colors.textSecondary,
  },
}));

const DOT_STYLES = {
  clean: 'clean',
  today: 'today',
  lapse: 'lapse',
  'before-start': null,
  future: null,
} as const satisfies Record<CalendarDayStatus, string | null>;

const DATE_STYLES = {
  clean: 'cleanDate',
  today: null,
  lapse: 'lapseDate',
  'before-start': 'mutedDate',
  future: 'mutedDate',
} as const satisfies Record<CalendarDayStatus, string | null>;
