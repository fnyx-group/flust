import * as fc from 'fast-check';

import { dateOfDay, localDayNumber, localToUtc, weekdayOf } from '@/domain/local-time';
import {
  dayBefore,
  NO_ANSWERS,
  suggestReminder,
  withAnswer,
  type HardMoment,
  type ReminderSuggestion,
  type SuggestionInput,
} from '@/domain/reminder-suggestion';
import { DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders';
import type { LapseFact, StatisticsFacts, UrgeFact } from '@/domain/statistics';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, type Timestamp } from '@/domain/time';
import { unwrap } from '@test/arbitraries';
import { zoneOffsetAt } from '@test/zones';

const paris = zoneOffsetAt('Europe/Paris');
const newYork = zoneOffsetAt('America/New_York');

const SUNDAY = 1;
const EVENING = 5;
// Wednesday 20 May 2026, at noon in Paris. The window goes back to 25 March, before summer time.
const TODAY = Date.UTC(2026, 4, 20) / MS_PER_DAY;
const NOW = Date.UTC(2026, 4, 20, 10);

// Days back from today: Sunday 17 May is 3 days back.
function time(daysBack: number, hour: number, minute = 0, offsetAt = paris): Timestamp {
  const local = { ...dateOfDay(TODAY - daysBack), hour, minute };
  return unwrap(localToUtc(local, offsetAt));
}

const urge = (startedAt: Timestamp, outcome: UrgeFact['outcome'] = 'held'): UrgeFact => ({
  startedAt,
  outcome,
});
const lapse = (at: Timestamp): LapseFact => ({ at, place: null, context: [] });
const facts = (urges: readonly UrgeFact[], lapses: readonly LapseFact[] = []): StatisticsFacts => ({
  urges,
  lapses,
  checkInContexts: [],
});

// The Sundays of the window, 8 of them: 3, 10, 17 up to 52 days back.
const sundays = (count: number, hour = 21) =>
  Array.from({ length: count }, (_, week) => urge(time(3 + 7 * week, hour)));
const evenings = (daysBack: readonly number[], hour = 21) =>
  daysBack.map((day) => urge(time(day, hour)));

function suggest(
  urges: readonly UrgeFact[],
  overrides: Partial<SuggestionInput> = {},
  now = NOW,
  offsetAt = paris,
) {
  return suggestReminder(
    {
      facts: facts(urges),
      settings: DEFAULT_REMINDER_SETTINGS,
      riskMoments: [],
      answers: NO_ANSWERS,
      latestLapse: null,
      ...overrides,
    },
    now,
    offsetAt,
  );
}

const SUNDAY_EVENING: ReminderSuggestion = {
  moment: { weekday: SUNDAY, slot: EVENING },
  count: 4,
  reminder: { weekday: SUNDAY, minute: 19 * 60 + 30 },
};

describe('a weekday that stands out', () => {
  it('needs four weeks of the last eight', () => {
    expect(suggest([])).toBeNull();
    expect(suggest(sundays(3))).toBeNull();
    expect(suggest(sundays(4))).toEqual(SUNDAY_EVENING);
  });

  it('needs half of all the hard moments', () => {
    // Other hours of other days, each its own moment.
    const others = [
      urge(time(1, 9)),
      urge(time(2, 13)),
      urge(time(4, 17)),
      urge(time(5, 13)),
      urge(time(6, 5)),
    ];
    expect(suggest([...sundays(4), ...others.slice(0, 4)])).toEqual(SUNDAY_EVENING);
    expect(suggest([...sundays(4), ...others])).toBeNull();
  });

  it('must be alone at the top', () => {
    const mondays = [2, 9, 16, 23].map((day) => urge(time(day, 21)));
    expect(suggest([...sundays(4), ...mondays])).toBeNull();
  });

  it('counts one bad day once, however many urges and lapses it had', () => {
    const badDay = Array.from({ length: 40 }, (_, index) => urge(time(3, 20, index)));
    expect(suggest(badDay)).toBeNull();
    expect(
      suggest([], { facts: facts([...badDay, ...sundays(3)], [lapse(time(3, 23, 50))]) }),
    ).toBeNull();
  });

  it('counts the lapses and the visits together, but not the visit of a lapse', () => {
    const visits = sundays(3);
    const at = time(24, 22);
    expect(suggest([], { facts: facts(visits, [lapse(at)]) })).toEqual(SUNDAY_EVENING);
    expect(suggest([...visits, urge(at, 'lapse')])).toBeNull();
    // A visit without an answer is one the person opened.
    expect(suggest([...visits, urge(at, 'closed')])).toEqual(SUNDAY_EVENING);
  });

  it('leaves out today, the days to come and those before the window', () => {
    const wednesdays = (weeks: readonly number[]) => weeks.map((week) => urge(time(7 * week, 9)));
    // 56 days back is the oldest day that counts, and 63 is out.
    expect(suggest(wednesdays([1, 2, 3, 8]))?.count).toBe(4);
    expect(suggest(wednesdays([1, 2, 3, 9]))).toBeNull();
    expect(suggest(wednesdays([0, 1, 2, 3]))).toBeNull();
    expect(suggest(wednesdays([-1, 1, 2, 3]))).toBeNull();
  });
});

// Two days in each of the eight weeks, over the seven weekdays.
const SPREAD = Array.from({ length: 16 }, (_, index) => {
  const week = Math.floor(index / 2);
  return 7 * week + 1 + (index % 7);
});
const EVERY_EVENING: ReminderSuggestion = {
  moment: { weekday: null, slot: EVENING },
  count: 16,
  reminder: { weekday: null, minute: 19 * 60 + 30 },
};

// Eight evenings on four other weekdays: with the eight Sundays, any day is as true as Sunday.
const OTHER_EVENINGS = evenings([1, 8, 9, 16, 18, 25, 27, 34]);

describe('any day', () => {
  it('needs sixteen days', () => {
    expect(suggest(evenings(SPREAD.slice(1)))).toBeNull();
    expect(suggest(evenings(SPREAD))).toEqual(EVERY_EVENING);
  });

  it('needs half of all the hard moments, and more than any other time', () => {
    const others = [...evenings(SPREAD.slice(0, 8), 9), ...evenings(SPREAD.slice(8), 13)];
    expect(suggest([...evenings(SPREAD), ...others])).toEqual(EVERY_EVENING);
    expect(suggest([...evenings(SPREAD), ...others, urge(time(1, 17))])).toBeNull();
    expect(suggest([...evenings(SPREAD), ...evenings(SPREAD, 9)])).toBeNull();
  });

  it('needs four weeks, so that one hard month is not a habit', () => {
    const threeWeeks = Array.from({ length: 16 }, (_, index) => index + 1);
    expect(suggest(evenings(threeWeeks))).toBeNull();
    expect(suggest(evenings([...threeWeeks.slice(0, 15), 22]))).toEqual(EVERY_EVENING);
  });

  it('needs four days of the week', () => {
    const threeWeekdays = [1, 8, 15, 22, 29, 36, 2, 9, 16, 23, 30, 3, 10, 17, 24, 31];
    expect(suggest(evenings(threeWeekdays))).toBeNull();
    expect(suggest(evenings([...threeWeekdays.slice(0, 15), 32]))).toEqual(EVERY_EVENING);
  });

  it('gives way to a weekday that stands out', () => {
    expect(suggest([...sundays(8), ...OTHER_EVENINGS])).toMatchObject({
      moment: { weekday: SUNDAY, slot: EVENING },
      count: 8,
    });
  });
});

describe('the time of the reminder', () => {
  it.each([
    [9, { weekday: SUNDAY, minute: 7 * 60 + 30 }],
    [12, { weekday: SUNDAY, minute: 11 * 60 + 30 }],
    [16, { weekday: SUNDAY, minute: 15 * 60 + 30 }],
    [23, { weekday: SUNDAY, minute: 19 * 60 + 30 }],
  ])('comes half an hour before the slot of %s h', (hour, reminder) => {
    expect(suggest(sundays(4, hour))?.reminder).toEqual(reminder);
  });

  it('comes the evening before for the hours after midnight', () => {
    expect(suggest(sundays(4, 0))).toMatchObject({
      moment: { weekday: SUNDAY, slot: 0 },
      reminder: { weekday: 7, minute: 23 * 60 + 30 },
    });
    expect(suggest(evenings(SPREAD, 2))?.reminder).toEqual({
      weekday: null,
      minute: 23 * 60 + 30,
    });
  });

  it('never wakes anyone before 4 in the morning', () => {
    expect(suggest(sundays(8, 4))).toBeNull();
    expect(suggest(sundays(8, 7))).toBeNull();
  });

  it('knows the day before each weekday', () => {
    expect(([1, 2, 3, 4, 5, 6, 7] as const).map(dayBefore)).toEqual([7, 1, 2, 3, 4, 5, 6]);
  });
});

describe('time zones and clock changes', () => {
  it('reads the day and the hour on the wall clock, on both sides of summer time', () => {
    // The clocks go forward on Sunday 29 March: 20:00 is 19:00 UTC the week before, then 18:00.
    const urges = [
      [3, 22],
      [3, 29],
      [4, 5],
      [4, 12],
    ].map(([month = 0, day = 0]) =>
      urge(unwrap(localToUtc({ year: 2026, month, day, hour: 20, minute: 0 }, paris))),
    );
    expect(urges.map(({ startedAt }) => new Date(startedAt).getUTCHours())).toEqual([
      19, 18, 18, 18,
    ]);
    expect(suggest(urges, {}, Date.UTC(2026, 4, 6, 10))).toEqual(SUNDAY_EVENING);
  });

  it('keeps 19:59 out of the evening, and 23:59 out of the next day', () => {
    const late = [3, 10, 17].map((day) => urge(time(day, 23, 59)));
    expect(suggest([...late, urge(time(24, 20))])).toEqual(SUNDAY_EVENING);
    expect(suggest([...late, urge(time(24, 19, 59))])).toBeNull();
    expect(suggest([...late, urge(time(24, 23, 59) + MS_PER_MINUTE)])).toBeNull();
  });

  it('follows the phone to another zone', () => {
    // 21:00 on Sunday in Paris is 15:00 on Sunday in New York.
    expect(suggest(sundays(4), {}, NOW, newYork)).toMatchObject({
      moment: { weekday: SUNDAY, slot: 3 },
      reminder: { weekday: SUNDAY, minute: 11 * 60 + 30 },
    });
  });

  it('never throws, and only states what it can count, whatever is stored', async () => {
    const at = fc.integer({ min: -100 * 24, max: 48 }).map((hours) => NOW + hours * MS_PER_HOUR);
    await fc.assert(
      fc.property(
        fc.array(at, { maxLength: 60 }),
        fc.array(at, { maxLength: 20 }),
        fc.constantFrom('Europe/Paris', 'America/New_York', 'Australia/Lord_Howe', 'UTC'),
        (urges, lapses, zone) => {
          const offsetAt = zoneOffsetAt(zone);
          const stored = facts(
            urges.map((startedAt) => urge(startedAt)),
            lapses.map(lapse),
          );
          const suggestion = suggest([], { facts: stored }, NOW, offsetAt);
          if (suggestion === null) return;
          const { weekday } = suggestion.moment;
          const today = localDayNumber(NOW, offsetAt);
          const days = new Set(
            [...urges, ...lapses]
              .map((instant) => localDayNumber(instant, offsetAt))
              .filter((day) => day >= today - 56 && day < today)
              .filter((day) => weekday === null || weekdayOf(day) === weekday),
          );
          expect(suggestion.count).toBeGreaterThanOrEqual(weekday === null ? 16 : 4);
          expect(suggestion.count).toBeLessThanOrEqual(days.size);
          expect(suggestion.count).toBeLessThanOrEqual(weekday === null ? 56 : 8);
        },
      ),
    );
  });
});

describe('after a lapse', () => {
  const logged = (at: Timestamp, recordedAt: Timestamp | null) => ({
    latestLapse: { id: 1, at, recordedAt },
  });

  it('says nothing for the six hours after it was logged', () => {
    const at = NOW - 6 * MS_PER_HOUR;
    expect(suggest(sundays(4), logged(at + 1, at + 1))).toBeNull();
    expect(suggest(sundays(4), logged(at, at))).toEqual(SUNDAY_EVENING);
  });

  it('counts those hours from when it was logged, not from when it happened', () => {
    const at = time(24, 21);
    const input = { facts: facts(sundays(3), [lapse(at)]) };
    expect(suggest([], { ...input, ...logged(at, NOW - MS_PER_MINUTE) })).toBeNull();
    // A backdated lapse then counts on the day and at the hour it was given.
    expect(suggest([], { ...input, ...logged(at, NOW - 7 * MS_PER_HOUR) })).toEqual(SUNDAY_EVENING);
    expect(suggest([], { ...input, ...logged(at, null) })).toEqual(SUNDAY_EVENING);
  });
});

describe('after an answer', () => {
  const answered = (daysBack: number, moment: HardMoment = SUNDAY_EVENING.moment) => ({
    answers: withAnswer(NO_ANSWERS, { ...SUNDAY_EVENING, moment }, TODAY - daysBack),
  });
  const tuesday = { weekday: 3, slot: 2 } as const;

  it('never suggests the same moment again', () => {
    expect(suggest(sundays(8), answered(400))).toBeNull();
    expect(suggest(sundays(8), answered(400, tuesday))?.count).toBe(8);
  });

  it('takes an answer for one weekday as one for any day at that time', () => {
    const both = [...sundays(8), ...OTHER_EVENINGS];
    expect(suggest(both, answered(400))).toBeNull();
    expect(suggest(both, answered(400, tuesday))?.moment).toEqual(SUNDAY_EVENING.moment);
    // Another weekday at that time, but not any day.
    const tuesdayEvening = { weekday: 3, slot: EVENING } as const;
    expect(suggest(evenings(SPREAD), answered(400, tuesdayEvening))).toBeNull();
    expect(suggest(sundays(4), answered(400, tuesdayEvening))).toEqual(SUNDAY_EVENING);
  });

  it('takes an answer for any day as one for each weekday at that time', () => {
    expect(suggest(sundays(4), answered(400, { weekday: null, slot: EVENING }))).toBeNull();
    expect(suggest(sundays(4), answered(400, { weekday: null, slot: 2 }))).toEqual(SUNDAY_EVENING);
  });

  it('waits until nothing it was based on counts any more', () => {
    expect(suggest(sundays(8), answered(0, tuesday))).toBeNull();
    expect(suggest(sundays(8), answered(56, tuesday))).toBeNull();
    expect(suggest(sundays(8), answered(57, tuesday))?.count).toBe(8);
  });

  it('waits too after a day still to come, answered with the clock ahead', () => {
    expect(suggest(sundays(8), answered(-10, tuesday))).toBeNull();
  });

  it('keeps every answer', () => {
    const first = withAnswer(NO_ANSWERS, SUNDAY_EVENING, 100);
    const second = withAnswer(first, { ...SUNDAY_EVENING, moment: tuesday }, 200);
    expect(second).toEqual({ answered: [SUNDAY_EVENING.moment, tuesday], day: 200 });
  });
});

describe('beside the other reminders', () => {
  const settings = DEFAULT_REMINDER_SETTINGS;

  it('is not suggested within an hour of the check-in, on either side of midnight', () => {
    const at = (minute: number) => ({ settings: { ...settings, checkIn: { on: true, minute } } });
    // For the hours after midnight, at 23:30 the evening before.
    const nights = sundays(4, 0);
    for (const minute of [22 * 60 + 31, 23 * 60 + 30, 5, 29]) {
      expect(suggest(nights, at(minute))).toBeNull();
    }
    expect(suggest(nights, at(22 * 60 + 30))?.count).toBe(4);
    expect(suggest(nights, at(30))?.count).toBe(4);
  });

  it('comes one at a time', () => {
    const harderHours = { on: true, weekday: 4, minute: 600 } as const;
    expect(suggest(sundays(4), { settings: { ...settings, harderHours } })).toBeNull();
    expect(
      suggest(sundays(4), {
        settings: { ...settings, harderHours: { ...harderHours, on: false } },
      }),
    ).toEqual(SUNDAY_EVENING);
  });

  it('is not suggested when a risk moment already has a reminder at that time', () => {
    const riskMoments = ['in-bed-at-night'] as const;
    expect(suggest(sundays(4), { riskMoments })).toEqual(SUNDAY_EVENING);
    const on = { settings: { ...settings, riskHours: true } };
    expect(suggest(sundays(4), { ...on, riskMoments })).toBeNull();
    expect(suggest(sundays(4, 0), { ...on, riskMoments })).toBeNull();
    expect(suggest(sundays(4, 17), { ...on, riskMoments })?.count).toBe(4);
    // Saturday at 10:00 is no reminder for a Sunday.
    expect(suggest(sundays(4, 9), { ...on, riskMoments: ['weekend'] })?.count).toBe(4);
    const saturdays = [4, 11, 18, 25].map((day) => urge(time(day, 9)));
    expect(suggest(saturdays, { ...on, riskMoments: ['weekend'] })).toBeNull();
  });

  it('is not suggested within an hour of the check-in', () => {
    const at = (minute: number) => ({
      settings: { ...settings, checkIn: { on: true, minute } },
    });
    expect(suggest(sundays(4), at(20 * 60 + 29))).toBeNull();
    expect(suggest(sundays(4), at(20 * 60 + 30))).toEqual(SUNDAY_EVENING);
    expect(
      suggest(sundays(4), { settings: { ...settings, checkIn: { on: false, minute: 1170 } } }),
    ).toEqual(SUNDAY_EVENING);
  });
});
