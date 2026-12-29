import { isRecord, parseJson } from '@/data/json-codec';
import { isWeekday } from '@/domain/local-time';
import {
  DEFAULT_REMINDER_SETTINGS,
  isMinuteOfDay,
  type ReminderSettings,
} from '@/domain/reminders';

export function encodeReminderSettings(settings: ReminderSettings): string {
  return JSON.stringify(settings);
}

// Corrupted settings fall back to their defaults field by field, so a damaged value turns a
// reminder off rather than blocking the app. Anything else is left out, such as the quote of the day,
// a reminder that flust had until December 2026: settings and backups from before still hold it.
export function decodeReminderSettings(text: string | null): ReminderSettings {
  const value = parseJson(text);
  const defaults = DEFAULT_REMINDER_SETTINGS;
  if (!isRecord(value)) return defaults;
  return {
    checkIn: decodeTimed(value.checkIn, defaults.checkIn),
    riskHours: value.riskHours === true,
    ranks: value.ranks === true,
    harderHours: decodeHarderHours(value.harderHours),
    checkInSince: Number.isSafeInteger(value.checkInSince) ? Number(value.checkInSince) : null,
  };
}

// Without a day and a time that can be read, there is no reminder to show or to plan.
function decodeHarderHours(value: unknown): ReminderSettings['harderHours'] {
  if (!isRecord(value) || !isMinuteOfDay(value.minute)) return null;
  if (value.weekday !== null && !isWeekday(value.weekday)) return null;
  return { on: value.on === true, weekday: value.weekday, minute: value.minute };
}

function decodeTimed(
  value: unknown,
  fallback: ReminderSettings['checkIn'],
): ReminderSettings['checkIn'] {
  if (!isRecord(value)) return fallback;
  return {
    on: value.on === true,
    minute: isMinuteOfDay(value.minute) ? value.minute : fallback.minute,
  };
}
