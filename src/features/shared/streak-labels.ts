import type { TFunction } from 'i18next';

import type { HoursAndMinutes, StreakDisplay } from '@/domain/streak';

// "12 days", "7 hours 40 minutes", "1 hour", "less than a minute".
export function spokenStreak(t: TFunction, display: StreakDisplay): string {
  if (display.unit === 'days') return t('units.day', { count: display.days });
  if (isFirstMinute(display)) return t('units.lessThanMinute');
  return spokenHoursMinutes(t, display);
}

export function isFirstMinute(display: StreakDisplay): boolean {
  return display.unit === 'hours' && display.hours === 0 && display.minutes === 0;
}

// "3 h 05", "3 h" or "40 min": no part is a zero.
export function shortHoursMinutes(t: TFunction, { hours, minutes }: HoursAndMinutes): string {
  if (hours === 0) return t('units.shortMinutes', { minutes });
  if (minutes === 0) return t('units.shortHours', { hours });
  return t('units.shortTime', { hours, minutes: String(minutes).padStart(2, '0') });
}

export function spokenHoursMinutes(t: TFunction, { hours, minutes }: HoursAndMinutes): string {
  const spokenMinutes = t('units.minute', { count: minutes });
  if (hours === 0) return spokenMinutes;
  const spokenHours = t('units.hour', { count: hours });
  if (minutes === 0) return spokenHours;
  return t('home.streak.spokenHoursMinutes', { hours: spokenHours, minutes: spokenMinutes });
}
