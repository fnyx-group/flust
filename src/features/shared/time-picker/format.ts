import type { LocalDateTime, Weekday } from '@/domain/local-time';
import { MS_PER_DAY } from '@/domain/time';
import { formatClockTime } from '@/features/shared/clock-time';

type LocalDate = Pick<LocalDateTime, 'year' | 'month' | 'day'>;

// Local fields are formatted as if they were UTC, so the device time zone cannot shift them a
// second time.
function format(language: string, options: Intl.DateTimeFormatOptions, utc: number): string {
  return new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' }).format(utc);
}

export function formatMonth(language: string, year: number, month: number): string {
  return format(language, { month: 'long', year: 'numeric' }, Date.UTC(year, month - 1, 1));
}

export function formatFullDate(language: string, { year, month, day }: LocalDate): string {
  return format(
    language,
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
    Date.UTC(year, month - 1, day),
  );
}

// "18 déc. 2026", for the end of a row.
export function formatShortDate(language: string, { year, month, day }: LocalDate): string {
  return format(
    language,
    { day: 'numeric', month: 'short', year: 'numeric' },
    Date.UTC(year, month - 1, day),
  );
}

// "Vendredi 18 décembre", from a local day number. With a capital, since it stands alone.
export function formatDay(language: string, day: number): string {
  const date = format(
    language,
    { weekday: 'long', day: 'numeric', month: 'long' },
    day * MS_PER_DAY,
  );
  return date.charAt(0).toLocaleUpperCase(language) + date.slice(1);
}

// "mardi 17 novembre 2026, 21 h 14": the date, a comma, then the time.
export function formatDateTime(language: string, local: LocalDateTime, hour12: boolean): string {
  const time = formatClockTime(language, local.hour, local.minute, hour12);
  return `${formatFullDate(language, local)}, ${time}`;
}

export function formatHour(language: string, hour: number, hour12: boolean): string {
  return format(language, { hour: 'numeric', hour12 }, Date.UTC(2000, 0, 1, hour));
}

export function formatMinute(minute: number): string {
  return String(minute).padStart(2, '0');
}

// 2 January 2000 was a Sunday, the day expo-localization numbers 1.
export function formatWeekdays(language: string, firstWeekday: Weekday): string[] {
  return Array.from({ length: 7 }, (_, index) =>
    format(language, { weekday: 'narrow' }, Date.UTC(2000, 0, 1 + firstWeekday + index)),
  );
}
