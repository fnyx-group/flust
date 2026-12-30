import { localDayNumber } from '@/domain/local-time';
import type { CalendarDay } from '@/domain/statistics';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import {
  figureText,
  heldText,
  leadingSlotText,
  monthCountText,
  slotText,
  spokenCount,
  spokenDay,
  streakRowText,
  suggestionText,
} from '@/features/statistics/labels';
import { createI18n } from '@/lib/i18n';
import { fixedOffset } from '@test/zones';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const english = createI18n('en').t;
const french = createI18n('fr').t;
const utc = fixedOffset(0);
const NBSP = '\u00a0';

const NOV_12 = Date.UTC(2026, 10, 12, 21);
const NOW = Date.UTC(2026, 10, 21, 9);

function day(status: CalendarDay['status']): CalendarDay {
  return { day: localDayNumber(NOV_12, utc), date: 12, status };
}

describe('calendar labels', () => {
  it('counts the clean days of the month', () => {
    expect(monthCountText(french, 'fr', 23, { year: 2026, month: 11 })).toBe(
      '23 jours propres en novembre 2026',
    );
    expect(monthCountText(french, 'fr', 1, { year: 2026, month: 11 })).toBe(
      '1 jour propre en novembre 2026',
    );
    expect(monthCountText(english, 'en', 0, { year: 2026, month: 2 })).toBeNull();
  });

  it('reads each day with its date and its state, never as missing', () => {
    expect(spokenDay(french, 'fr', day('clean'))).toBe('12 novembre, jour propre');
    expect(spokenDay(french, 'fr', day('lapse'))).toBe('12 novembre, écart noté');
    expect(spokenDay(french, 'fr', day('today'))).toBe("12 novembre, aujourd'hui");
    expect(spokenDay(french, 'fr', day('before-start'))).toBe('12 novembre');
    expect(spokenDay(english, 'en', day('future'))).toBe('November 12');
  });
});

describe('streakRowText', () => {
  it('writes the streak in progress from its start, in days', () => {
    expect(
      streakRowText(french, 'fr', { start: NOV_12, end: null, ms: NOW - NOV_12 }, utc, NOW),
    ).toEqual({
      dates: 'Depuis le 12 novembre',
      value: '8',
      unit: 'jours',
      spokenLabel: 'Depuis le 12 novembre, 8 jours',
    });
  });

  it('writes an earlier streak between its dates', () => {
    const start = Date.UTC(2026, 10, 3, 8);
    const text = streakRowText(english, 'en', { start, end: NOV_12, ms: NOV_12 - start }, utc, NOW);
    expect(text.dates).toBe('From November 3 to November 12');
    expect(text.spokenLabel).toBe('From November 3 to November 12, 9 days');
  });

  it('writes hours and minutes under a day, on the day it began and ended', () => {
    const start = NOV_12 - 5 * MS_PER_HOUR - 20 * MS_PER_MINUTE;
    const text = streakRowText(french, 'fr', { start, end: NOV_12, ms: NOV_12 - start }, utc, NOW);
    expect(text).toEqual({
      dates: 'Le 12 novembre',
      value: `5${NBSP}h${NBSP}20`,
      unit: null,
      spokenLabel: 'Le 12 novembre, 5 heures 20 minutes',
    });
  });

  it('never starts with a zero under an hour', () => {
    const row = (ms: number, end: number | null) =>
      streakRowText(french, 'fr', { start: NOV_12, end, ms }, utc, NOW).value;
    expect(row(12 * MS_PER_MINUTE, NOV_12 + 12 * MS_PER_MINUTE)).toBe(`12${NBSP}min`);
    expect(row(0, null)).toBe("moins d'une minute");
  });

  it('writes the first day of a month "1er" in French', () => {
    const start = Date.UTC(2026, 10, 1, 8);
    expect(streakRowText(french, 'fr', { start, end: null, ms: NOW - start }, utc, NOW).dates).toBe(
      'Depuis le 1er novembre',
    );
    expect(
      streakRowText(english, 'en', { start, end: null, ms: NOW - start }, utc, NOW).dates,
    ).toBe('Since November 1');
  });

  it('adds the years when a date is in another year', () => {
    const start = Date.UTC(2025, 11, 28, 8);
    const end = start + 6 * MS_PER_DAY;
    const text = streakRowText(french, 'fr', { start, end, ms: end - start }, utc, NOW);
    expect(text.dates).toBe('Du 28 décembre 2025 au 3 janvier 2026');
  });

  it('reads the dates in the zone it is given', () => {
    // 21:00 UTC on November 12 is already November 13 in Tokyo.
    const text = streakRowText(
      english,
      'en',
      { start: NOV_12, end: null, ms: NOW - NOV_12 },
      fixedOffset(9 * 60),
      NOW,
    );
    expect(text.dates).toBe('Since November 13');
  });
});

describe('counts and hours', () => {
  it('reads a count with its label', () => {
    expect(spokenCount(french, 'Le stress', 3)).toBe('Le stress, 3 fois');
    expect(spokenCount(english, 'Stress', 1)).toBe('Stress, once');
    expect(spokenCount(english, 'Stress', 2)).toBe('Stress, 2 times');
  });

  it('names the slots in the phone format, the last one up to midnight', () => {
    expect(slotText(french, 'fr', 0, false)).toBe(`0${NBSP}h à 4${NBSP}h`);
    expect(slotText(french, 'fr', 5, false)).toBe(`20${NBSP}h à minuit`);
    expect(slotText(english, 'en', 1, true)).toMatch(/^4:00\sAM to 8:00\sAM$/);
    expect(slotText(english, 'en', 5, true)).toMatch(/^8:00\sPM to midnight$/);
  });

  it('says when urges and lapses mostly come', () => {
    expect(leadingSlotText(french, 'fr', 5, false)).toBe(
      `C'est souvent plus dur entre 20${NBSP}h et minuit.`,
    );
    expect(leadingSlotText(english, 'en', 2, false)).toBe(
      "It's often harder between 08:00 and 12:00.",
    );
  });
});

describe('figureText', () => {
  it('gives the days with their unit, and reads both', () => {
    expect(figureText(french, 'Cumul', { unit: 'days', days: 54 })).toEqual({
      label: 'Cumul',
      number: '54',
      unit: 'jours',
      spokenLabel: 'Cumul, 54 jours',
    });
  });

  it('shows the hours of the first day, and reads the minutes too', () => {
    const text = figureText(english, 'Current', { unit: 'hours', hours: 7, minutes: 40 });
    expect(text).toMatchObject({ number: '7', unit: 'hours' });
    expect(text?.spokenLabel).toBe('Current, 7 hours 40 minutes');
  });
});

describe('held urges', () => {
  it.each([
    [0, 0, 'Quand tu touches "J\'ai tenu" pendant une envie, c\'est gard\u00e9 ici.'],
    [1, 0, 'Tu as tenu une fois.'],
    [12, 0, 'Tu as tenu 12 fois.'],
    [1, 1, 'Tu as tenu une fois ce mois-ci.'],
    [3, 3, 'Tu as tenu 3 fois ce mois-ci.'],
    [12, 3, 'Tu as tenu 12 fois, dont 3 ce mois-ci.'],
  ])('says %s in all with %s this month', (total, thisMonth, text) => {
    expect(heldText(french, { total, thisMonth })).toBe(text);
  });

  it('says it in English', () => {
    expect(heldText(english, { total: 1, thisMonth: 0 })).toBe('You held on once.');
    expect(heldText(english, { total: 12, thisMonth: 1 })).toBe(
      'You held on 12 times, 1 of them this month.',
    );
  });
});

describe('a suggested reminder', () => {
  const NNBSP = '\u202f';
  const sunday = {
    moment: { weekday: 1, slot: 5 },
    count: 5,
    reminder: { weekday: 1, minute: 19 * 60 + 30 },
  } as const;

  it('names the weekday, what was counted and the time', () => {
    expect(suggestionText(french, 'fr', sunday, false)).toEqual({
      pattern: `Le dimanche, c'est souvent plus dur entre 20${NBSP}h et minuit.`,
      source:
        '5 semaines sur les 8 derni\u00e8res, d\'apr\u00e8s tes \u00e9carts et les fois o\u00f9 tu as touch\u00e9 "J\'ai une envie".',
      question: `Tu veux un rappel juste avant, le dimanche \u00e0 19${NBSP}h${NBSP}30${NNBSP}?`,
    });
    expect(suggestionText(english, 'en', sunday, false)).toEqual({
      pattern: "On Sundays, it's often harder between 20:00 and midnight.",
      source:
        '5 of the last 8 weeks, based on your lapses and the times you tapped "I have an urge".',
      question: 'Would you like a reminder just before, on Sundays at 19:30?',
    });
  });

  it('names the night of the hours after midnight, reminded the evening before', () => {
    const night = {
      moment: { weekday: 1, slot: 0 },
      count: 4,
      reminder: { weekday: 7, minute: 23 * 60 + 30 },
    } as const;
    const text = suggestionText(french, 'fr', night, false);
    expect(text.pattern).toBe(
      `Dans la nuit du samedi au dimanche, c'est souvent plus dur entre 0${NBSP}h et 4${NBSP}h.`,
    );
    expect(text.question).toContain('le samedi \u00e0 23');
  });

  it('names no weekday when it is about any of them', () => {
    const any = {
      moment: { weekday: null, slot: 5 },
      count: 20,
      reminder: { weekday: null, minute: 19 * 60 + 30 },
    } as const;
    expect(suggestionText(english, 'en', any, false)).toEqual({
      pattern: "When it's hard, it's often between 20:00 and midnight.",
      source:
        '20 days in the last 8 weeks, based on your lapses and the times you tapped "I have an urge".',
      question: 'Would you like a reminder just before, every day at 19:30?',
    });
    const text = suggestionText(french, 'fr', any, false);
    expect(text.pattern).toBe(`Quand c'est dur, c'est souvent entre 20${NBSP}h et minuit.`);
    expect(text.question).toBe(
      `Tu veux un rappel juste avant, tous les jours \u00e0 19${NBSP}h${NBSP}30${NNBSP}?`,
    );
  });
});
