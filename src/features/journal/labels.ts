import type { TFunction } from 'i18next';

import type { NoteGroupKey, NoteSummary } from '@/domain/journal';
import type { LocalDateTime } from '@/domain/local-time';
import { MS_PER_DAY } from '@/domain/time';
import { formatClockTime } from '@/features/shared/clock-time';
import { capitalize, formatDate } from '@/features/shared/format-date';

export const PROMPT_IDS = ['helped', 'tomorrow'] as const;
export type PromptId = (typeof PROMPT_IDS)[number];

// The spoken text of a row stops near this length: enough to recognize the note.
const SPOKEN_EXCERPT_LENGTH = 100;

// "12" and "nov.", the parts of the date beside a note in the list, from its stored local day.
export function noteListDay(language: string, day: number) {
  const at = day * MS_PER_DAY;
  return {
    day: formatDate(language, { day: 'numeric' }, at),
    month: formatDate(language, { month: 'short' }, at),
  };
}

// "Mercredi 12 nov.", the same day with its weekday, as screen readers read it.
export function noteListDate(language: string, day: number): string {
  return capitalize(
    language,
    formatDate(language, { weekday: 'long', day: 'numeric', month: 'short' }, day * MS_PER_DAY),
  );
}

// "Octobre", or "Octobre 2025" for a month of another year than the current one.
export function noteGroupTitle(
  t: TFunction,
  language: string,
  key: NoteGroupKey,
  currentYear: number,
): string {
  switch (key.kind) {
    case 'this-week':
      return t('journal.groups.thisWeek');
    case 'last-week':
      return t('journal.groups.lastWeek');
    case 'month': {
      const options: Intl.DateTimeFormatOptions =
        key.year === currentYear ? { month: 'long' } : { month: 'long', year: 'numeric' };
      return capitalize(
        language,
        formatDate(language, options, Date.UTC(key.year, key.month - 1, 1)),
      );
    }
  }
}

// "Jeudi 13 novembre, 22 h 14", with the year when it is not the current one. The time follows
// the device's 12 or 24 hour setting, like the time pickers.
export function noteDateTime(
  t: TFunction,
  language: string,
  local: LocalDateTime,
  currentYear: number,
  hour12: boolean,
): string {
  const { year, month, day, hour, minute } = local;
  const at = Date.UTC(year, month - 1, day, hour, minute);
  const dateOptions: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  };
  if (year !== currentYear) dateOptions.year = 'numeric';
  const date = capitalize(language, formatDate(language, dateOptions, at));
  const time = formatClockTime(language, hour, minute, hour12);
  return t('journal.note.dateTime', { date, time });
}

// Blank lines would leave empty lines in the three lines of a row, so they shrink to one line
// break.
export function noteListExcerpt(excerpt: string): string {
  return excerpt.replace(/\n\s*\n/g, '\n');
}

// Screen readers read a row as one button: its date, its title if any, then the start of the text
// on one line, cut after a word near SPOKEN_EXCERPT_LENGTH so a long note is not read in full.
export function noteRowLabel(language: string, note: NoteSummary): string {
  return [noteListDate(language, note.day), note.title, spokenExcerpt(note.excerpt)]
    .filter((part) => part !== null)
    .join(', ');
}

// The cut falls inside a text without spaces. Most emoji take two units of the string, and half of
// one is not a character. A flag or a joined emoji, made of several, can still lose a part.
function cutWhole(line: string): string {
  const last = line.charCodeAt(SPOKEN_EXCERPT_LENGTH - 1);
  const isFirstHalf = last >= 0xd800 && last <= 0xdbff;
  return line.slice(0, SPOKEN_EXCERPT_LENGTH - (isFirstHalf ? 1 : 0));
}

function spokenExcerpt(excerpt: string): string {
  const line = excerpt.replace(/\s+/g, ' ').trim();
  if (line.length <= SPOKEN_EXCERPT_LENGTH) return line;
  const cut = line.slice(0, SPOKEN_EXCERPT_LENGTH + 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 0 ? cut.slice(0, space) : cutWhole(line)).trimEnd()}...`;
}
