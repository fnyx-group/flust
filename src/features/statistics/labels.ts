import type { TFunction } from 'i18next';

import { dayBefore, SUGGESTION_WEEKS, type ReminderSuggestion } from '@/domain/reminder-suggestion';
import { dateOfDay, utcToLocal, type UtcOffsetAt } from '@/domain/local-time';
import {
  HOURS_PER_SLOT,
  type CalendarDay,
  type HeldUrges,
  type PastStreak,
} from '@/domain/statistics';
import { streakDisplay, type StreakDisplay } from '@/domain/streak';
import type { Timestamp } from '@/domain/time';
import { counterParts } from '@/features/home/labels';
import { formatReminderTime } from '@/features/reminders/labels';
import { formatClockTime } from '@/features/shared/clock-time';
import { formatDate, formatWeekday } from '@/features/shared/format-date';
import { isFirstMinute, shortHoursMinutes, spokenStreak } from '@/features/shared/streak-labels';
import { formatMonth } from '@/features/shared/time-picker/format';

type LocalDate = { readonly year: number; readonly month: number; readonly day: number };

function dayOf(language: string, { year, month, day }: LocalDate, withYear: boolean): string {
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
  if (withYear) options.year = 'numeric';
  return formatDate(language, options, Date.UTC(year, month - 1, day));
}

// "23 jours propres en novembre 2026", or nothing for a month without one.
export function monthCountText(
  t: TFunction,
  language: string,
  cleanDays: number,
  { year, month }: { year: number; month: number },
): string | null {
  if (cleanDays === 0) return null;
  const name = formatMonth(language, year, month);
  return t('statistics.calendar.count', { count: cleanDays, month: name });
}

// "12 novembre, jour propre". Days before the start and to come are read with their date only.
export function spokenDay(t: TFunction, language: string, cell: CalendarDay): string {
  const date = dayOf(language, dateOfDay(cell.day), false);
  switch (cell.status) {
    case 'clean':
      return t('statistics.calendar.spoken.clean', { date });
    case 'lapse':
      return t('statistics.calendar.spoken.lapse', { date });
    case 'today':
      return t('statistics.calendar.spoken.today', { date });
    case 'before-start':
    case 'future':
      return date;
  }
}

export type FigureText = {
  readonly label: string;
  readonly number: string;
  readonly unit: string;
  readonly spokenLabel: string;
};

// "En cours", "24", "jours", read as "En cours, 24 jours". Null in the first minute, which has no
// number.
export function figureText(t: TFunction, label: string, display: StreakDisplay): FigureText | null {
  const parts = counterParts(t, display);
  if ('phrase' in parts) return null;
  const { number, unit } = parts;
  const value = spokenStreak(t, display);
  return { label, number, unit, spokenLabel: t('statistics.figures.spoken', { label, value }) };
}

export type StreakRowText = {
  readonly dates: string;
  // The number and its unit apart, so the number can use the figures' typeface.
  readonly value: string;
  readonly unit: string | null;
  readonly spokenLabel: string;
};

// "Depuis le 12 novembre" for the streak in progress, "Du 3 novembre au 12 novembre" for an
// earlier one, "Le 3 novembre" when it began and ended the same day. The year shows when either
// date is in another year than today.
export function streakRowText(
  t: TFunction,
  language: string,
  streak: PastStreak,
  offsetAt: UtcOffsetAt,
  now: Timestamp,
): StreakRowText {
  const currentYear = utcToLocal(now, offsetAt).year;
  const start = utcToLocal(streak.start, offsetAt);
  const end = streak.end === null ? null : utcToLocal(streak.end, offsetAt);
  const withYear = start.year !== currentYear || (end !== null && end.year !== currentYear);
  const from = dayOf(language, start, withYear);
  let dates: string;
  if (end === null) dates = t('statistics.streaks.since', { date: from });
  else if (end.year === start.year && end.month === start.month && end.day === start.day)
    dates = t('statistics.streaks.on', { date: from });
  else
    dates = t('statistics.streaks.range', {
      start: from,
      end: dayOf(language, end, withYear),
    });

  const display = streakDisplay(streak.ms);
  const length = spokenStreak(t, display);
  let value = length;
  if (display.unit === 'days') value = String(display.days);
  else if (!isFirstMinute(display)) value = shortHoursMinutes(t, display);
  const unit =
    display.unit === 'days' ? t('statistics.streaks.days', { count: display.days }) : null;
  return {
    dates,
    value,
    unit,
    spokenLabel: t('statistics.streaks.spoken', { dates, length }),
  };
}

// "Tu as tenu 12 fois, dont 3 ce mois-ci." A month without one is not said, never shown as a zero.
export function heldText(t: TFunction, { total, thisMonth }: HeldUrges): string {
  if (total === 0) return t('statistics.held.none');
  if (thisMonth === 0) return t('statistics.held.all', { count: total });
  if (thisMonth === total) return t('statistics.held.thisMonth', { count: total });
  return t('statistics.held.both', { total, thisMonth });
}

// "Le stress, 3 fois".
export function spokenCount(t: TFunction, label: string, count: number): string {
  return t('statistics.spokenCount', { label, count });
}

// "20 h à minuit", "4:00 AM to 8:00 AM": the slot from its first hour, in the phone's format.
export function slotText(t: TFunction, language: string, slot: number, hour12: boolean): string {
  return t('statistics.hours.range', slotBounds(t, language, slot, hour12));
}

// "C'est souvent plus dur entre 20 h et minuit."
export function leadingSlotText(
  t: TFunction,
  language: string,
  slot: number,
  hour12: boolean,
): string {
  return t('statistics.hours.leading', slotBounds(t, language, slot, hour12));
}

export type SuggestionText = {
  readonly pattern: string;
  readonly source: string;
  readonly question: string;
};

// What was counted, then the question: "Le dimanche, c'est souvent plus dur entre 20 h et minuit."
// The hours after midnight are named after the night, since they feel like the end of the day before.
export function suggestionText(
  t: TFunction,
  language: string,
  { moment, count, reminder }: ReminderSuggestion,
  hour12: boolean,
): SuggestionText {
  const bounds = slotBounds(t, language, moment.slot, hour12);
  const counted = { number: count, of: SUGGESTION_WEEKS };
  const time = formatReminderTime(language, reminder.minute, hour12);
  if (moment.weekday === null || reminder.weekday === null) {
    return {
      pattern: t('statistics.suggestion.anyDay', bounds),
      source: t('statistics.suggestion.days', counted),
      question: t('statistics.suggestion.askAnyDay', { time }),
    };
  }
  const weekday = formatWeekday(language, moment.weekday);
  const before = formatWeekday(language, dayBefore(moment.weekday));
  return {
    pattern:
      moment.slot === 0
        ? t('statistics.suggestion.night', { ...bounds, before, weekday })
        : t('statistics.suggestion.weekday', { ...bounds, weekday }),
    source: t('statistics.suggestion.weeks', counted),
    question: t('statistics.suggestion.askWeekday', {
      weekday: formatWeekday(language, reminder.weekday),
      time,
    }),
  };
}

function slotBounds(
  t: TFunction,
  language: string,
  slot: number,
  hour12: boolean,
): { start: string; end: string } {
  const startHour = slot * HOURS_PER_SLOT;
  const endHour = startHour + HOURS_PER_SLOT;
  return {
    start: formatClockTime(language, startHour, 0, hour12),
    end:
      endHour === 24
        ? t('statistics.hours.midnight')
        : formatClockTime(language, endHour, 0, hour12),
  };
}
