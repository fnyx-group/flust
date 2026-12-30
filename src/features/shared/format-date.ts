import type { Weekday } from '@/domain/local-time';

// Creating a formatter costs far more than using one, and each row of a list formats its date, so
// formatters are kept per language and options.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(language: string, options: Intl.DateTimeFormatOptions) {
  const key = `${language} ${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' });
    formatters.set(key, formatter);
  }
  return formatter;
}

// Every date that flust writes goes through here. Local fields and day numbers are formatted as if
// they were UTC, so the device time zone cannot shift them a second time. French writes the first
// day of a month "1er", which the platforms do not: "Vendredi 1er janvier". A day alone, as in a
// calendar, stays a number.
export function formatDate(
  language: string,
  options: Intl.DateTimeFormatOptions,
  utc: number,
): string {
  const formatter = formatterFor(language, options);
  if (!language.startsWith('fr') || options.day === undefined || options.month === undefined) {
    return formatter.format(utc);
  }
  return formatter
    .formatToParts(utc)
    .map(({ type, value }) => (type === 'day' && value === '1' ? '1er' : value))
    .join('');
}

// "dimanche", "Sunday". 2 January 2000 was a Sunday, the weekday 1.
export function formatWeekday(language: string, weekday: Weekday): string {
  return formatDate(language, { weekday: 'long' }, Date.UTC(2000, 0, 1 + weekday));
}

// For a date that stands alone, or starts a line.
export function capitalize(language: string, text: string): string {
  return text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
}
