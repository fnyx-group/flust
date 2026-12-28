import { noteDateTime, noteListDate, noteListDay } from '@/features/journal/labels';
import { formatDate } from '@/features/shared/format-date';
import {
  formatDateTime,
  formatDay,
  formatFullDate,
  formatShortDate,
} from '@/features/shared/time-picker/format';
import { createI18n } from '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const FIRST = Date.UTC(2027, 0, 1) / 86_400_000;
const first = { year: 2027, month: 1, day: 1, hour: 9, minute: 5 };
const french = createI18n('fr').t;

it('writes the first of a month as French does, wherever a date shows', () => {
  expect(formatDay('fr', FIRST)).toBe('Vendredi 1er janvier');
  expect(formatFullDate('fr', first)).toBe('vendredi 1er janvier 2027');
  expect(formatShortDate('fr', first)).toBe('1er janv. 2027');
  expect(formatDateTime('fr', first, false)).toBe('vendredi 1er janvier 2027, 9\u00a0h\u00a005');
  expect(noteListDate('fr', FIRST)).toBe('Vendredi 1er janv.');
  expect(noteDateTime(french, 'fr', first, 2027, false)).toBe(
    'Vendredi 1er janvier, 9\u00a0h\u00a005',
  );
});

it('changes no other day, no other language, and no day alone', () => {
  for (const day of [2, 10, 11, 21, 31]) {
    expect(formatShortDate('fr', { year: 2027, month: 1, day })).toBe(`${day} janv. 2027`);
  }
  expect(formatDay('en', FIRST)).toBe('Friday, January 1');
  expect(noteListDay('fr', FIRST)).toEqual({ day: '1', month: 'janv.' });
});

it('never shifts the local fields by a time zone', () => {
  const options = { day: 'numeric', month: 'long' } as const;
  expect(formatDate('fr', options, Date.UTC(2027, 0, 1))).toBe('1er janvier');
  expect(formatDate('fr', options, Date.UTC(2027, 0, 1, 23, 59))).toBe('1er janvier');
});
