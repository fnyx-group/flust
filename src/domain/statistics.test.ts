import * as fc from 'fast-check';

import { dateOfDay, localDayNumber, localToUtc, type UtcOffsetAt } from '@/domain/local-time';
import { RISK_MOMENT_IDS } from '@/domain/presets';
import {
  calendarMonth,
  calendarMonths,
  frequentMoments,
  frequentPlaces,
  heldUrges,
  MIN_EVENTS,
  riskyHours,
  streakHistory,
  TOP_COUNT,
  type CalendarDayStatus,
  type LapseFact,
  type StatisticsFacts,
  type UrgeFact,
} from '@/domain/statistics';
import { streakSegments, totalCleanDays } from '@/domain/streak';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, wholeDays } from '@/domain/time';
import { URGE_WAVE_MS } from '@/domain/urge';
import { weekStrip } from '@/domain/week';
import { journeyFrom, journeyInput, journeyOf, unwrap } from '@test/arbitraries';
import { fixedOffset, zoneOffsetAt } from '@test/zones';

const paris = zoneOffsetAt('Europe/Paris');
const newYork = zoneOffsetAt('America/New_York');
const tokyo = zoneOffsetAt('Asia/Tokyo');

function localTime(
  offsetAt: UtcOffsetAt,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): number {
  return unwrap(localToUtc({ year: 2026, month, day, hour, minute }, offsetAt));
}

const parisTime = (month: number, day: number, hour: number, minute = 0) =>
  localTime(paris, month, day, hour, minute);

const NO_FACTS: StatisticsFacts = { lapses: [], urges: [], checkInContexts: [] };

function lapse(at: number, details: Partial<LapseFact> = {}): LapseFact {
  return { at, place: null, context: [], ...details };
}

describe('calendarMonth', () => {
  const start = parisTime(3, 10, 21);
  const today = localDayNumber(parisTime(3, 20, 9), paris);

  function statuses(
    journey = journeyOf(start),
    offsetAt: UtcOffsetAt = paris,
    day = today,
  ): (CalendarDayStatus | null)[] {
    return calendarMonth(journey, { year: 2026, month: 3 }, 2, day, offsetAt).cells.map(
      (cell) => cell?.status ?? null,
    );
  }

  it('lays out the month in weeks from the first weekday, with the dates and day numbers', () => {
    const month = calendarMonth(journeyOf(start), { year: 2026, month: 3 }, 2, today, paris);
    // March 1, 2026 is a Sunday: six empty cells before it in a week from Monday.
    expect(month.cells.slice(0, 7).map((cell) => cell?.date ?? null)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      1,
    ]);
    expect(month.cells.length % 7).toBe(0);
    expect(month.cells.find((cell) => cell?.date === 20)?.day).toBe(today);
  });

  it('marks the days before the start, the clean days, today and the days to come', () => {
    const days = statuses().filter((status) => status !== null);
    expect(days.slice(0, 9)).toEqual(Array(9).fill('before-start'));
    expect(days.slice(9, 19)).toEqual(Array(10).fill('clean'));
    expect(days[19]).toBe('today');
    expect(days.slice(20)).toEqual(Array(11).fill('future'));
  });

  it('marks the local days of lapses, today included', () => {
    const journey = journeyOf(start, [parisTime(3, 14, 0, 10), parisTime(3, 20, 7)]);
    const days = statuses(journey).filter((status) => status !== null);
    expect(days[13]).toBe('lapse');
    expect(days[19]).toBe('lapse');
  });

  it('counts the clean days only, never today or a day with a lapse', () => {
    const journey = journeyOf(start, [parisTime(3, 14, 0, 10)]);
    expect(calendarMonth(journey, { year: 2026, month: 3 }, 2, today, paris).cleanDays).toBe(9);
  });

  it('follows the summer time change at local midnight', () => {
    // Paris moves to summer time on March 29, 2026: a lapse at 0:30 that night is on the 29th.
    const journey = journeyOf(start, [parisTime(3, 29, 0, 30)]);
    const later = localDayNumber(parisTime(3, 31, 12), paris);
    const days = statuses(journey, paris, later).filter((status) => status !== null);
    expect(days[27]).toBe('clean');
    expect(days[28]).toBe('lapse');
  });

  it('reads the days in the zone it is given', () => {
    // 23:30 in New York on March 14 is already March 15 in Paris and Tokyo.
    const at = localTime(newYork, 3, 14, 23, 30);
    const journey = journeyOf(start, [at]);
    for (const [offsetAt, date] of [
      [newYork, 14],
      [paris, 15],
      [tokyo, 15],
    ] as const) {
      const day = localDayNumber(parisTime(3, 20, 12), offsetAt);
      const days = statuses(journey, offsetAt, day).filter((status) => status !== null);
      expect(days[date - 1]).toBe('lapse');
    }
  });

  it('agrees with the week strip on the last seven days, in real zones and fixed offsets', async () => {
    const zones = fc.oneof(
      fc.constantFrom(paris, newYork, tokyo),
      fc.integer({ min: -12 * 60, max: 14 * 60 }).map(fixedOffset),
    );
    await fc.assert(
      fc.property(journeyInput, zones, (input, offsetAt) => {
        const journey = journeyFrom(input);
        const day = localDayNumber(input.now, offsetAt);
        return weekStrip(journey, day, offsetAt).every((entry) => {
          const { year, month } = dateOfDay(entry.day);
          const cell = calendarMonth(journey, { year, month }, 2, day, offsetAt).cells.find(
            (candidate) => candidate?.day === entry.day,
          );
          return cell?.status === entry.status;
        });
      }),
    );
  });

  it('shows a month before the start as before the start, with no clean day', () => {
    const month = calendarMonth(journeyOf(start), { year: 2026, month: 2 }, 2, today, paris);
    expect(month.cells.every((cell) => cell === null || cell.status === 'before-start')).toBe(true);
    expect(month.cleanDays).toBe(0);
  });

  it('crosses from December to January without losing a day', () => {
    const journey = journeyOf(localTime(paris, 12, 30, 9));
    const morning = unwrap(localToUtc({ year: 2027, month: 1, day: 2, hour: 9, minute: 0 }, paris));
    const later = localDayNumber(morning, paris);
    const december = calendarMonth(journey, { year: 2026, month: 12 }, 2, later, paris);
    const january = calendarMonth(journey, { year: 2027, month: 1 }, 2, later, paris);
    const last = december.cells.findLast((cell) => cell !== null);
    const first = january.cells.find((cell) => cell !== null);
    expect(first?.day).toBe((last?.day ?? 0) + 1);
    expect([december.cleanDays, january.cleanDays]).toEqual([2, 1]);
    expect(first?.status).toBe('clean');
  });

  it('lays out February 29 in a leap year', () => {
    const journey = journeyOf(Date.UTC(2028, 0, 1, 12));
    const later = Math.floor(Date.UTC(2028, 2, 5) / MS_PER_DAY);
    const month = calendarMonth(journey, { year: 2028, month: 2 }, 2, later, fixedOffset(0));
    const days = month.cells.filter((cell) => cell !== null);
    expect(days).toHaveLength(29);
    expect(month.cleanDays).toBe(29);
  });
});

describe('calendarMonths', () => {
  it('runs from the month of the first local day to the current month', () => {
    const journey = journeyOf(parisTime(1, 31, 23, 30));
    const today = localDayNumber(parisTime(4, 2, 9), paris);
    expect(calendarMonths(journey, today, paris)).toEqual({
      first: { year: 2026, month: 1 },
      last: { year: 2026, month: 4 },
    });
    // 23:30 on January 31 in Paris is still January 31 in New York, but February 1 in Tokyo.
    expect(calendarMonths(journey, today, tokyo).first).toEqual({ year: 2026, month: 2 });
  });

  it('shows the current month only when the clock is set before the start', () => {
    const journey = journeyOf(parisTime(6, 1, 9));
    const today = localDayNumber(parisTime(5, 20, 9), paris);
    expect(calendarMonths(journey, today, paris)).toEqual({
      first: { year: 2026, month: 5 },
      last: { year: 2026, month: 5 },
    });
  });
});

describe('streakHistory', () => {
  const start = parisTime(1, 1, 9);
  const now = parisTime(2, 1, 9);

  it('shows the streak in progress alone without a lapse', () => {
    expect(streakHistory(journeyOf(start), now)).toEqual([{ start, end: null, ms: now - start }]);
  });

  it('lists the streak in progress, then the earlier ones, latest first', () => {
    const first = parisTime(1, 10, 22);
    const second = parisTime(1, 20, 23);
    expect(streakHistory(journeyOf(start, [first, second]), now)).toEqual([
      { start: second, end: null, ms: now - second },
      { start: first, end: second, ms: second - first },
      { start, end: first, ms: first - start },
    ]);
  });

  it('keeps a streak in progress of no time, right after a lapse', () => {
    const history = streakHistory(journeyOf(start, [now]), now);
    expect(history[0]).toEqual({ start: now, end: null, ms: 0 });
    expect(history).toHaveLength(2);
  });

  it('leaves out an earlier streak shorter than a minute, between two lapses in a row', () => {
    const at = parisTime(1, 10, 22);
    const soon = at + 59_000;
    expect(streakHistory(journeyOf(start, [at, soon]), now).map((streak) => streak.start)).toEqual([
      soon,
      start,
    ]);
    const minute = at + 60_000;
    expect(streakHistory(journeyOf(start, [at, minute]), now)).toHaveLength(3);
  });

  it('caps every streak at now when the clock moved back, and leaves out the one to come', () => {
    const later = parisTime(3, 1, 9);
    expect(streakHistory(journeyOf(start, [later]), now)).toEqual([
      { start, end: now, ms: now - start },
    ]);
  });

  it('adds up to the total clean days, streak by streak', async () => {
    await fc.assert(
      fc.property(journeyInput, (input) => {
        const journey = journeyFrom(input);
        const total = streakHistory(journey, input.now).reduce(
          (sum, streak) => sum + wholeDays(streak.ms),
          0,
        );
        return total === totalCleanDays(journey, input.now);
      }),
    );
  });

  it('covers the journey without a gap, from the start to now', async () => {
    await fc.assert(
      fc.property(journeyInput, (input) => {
        const segments = streakSegments(journeyFrom(input), input.now);
        return segments.every(
          (segment, index) =>
            segment.end >= segment.start &&
            (index === 0
              ? segment.start === Math.min(input.start, input.now)
              : segment.start === segments[index - 1]?.end),
        );
      }),
    );
  });
});

describe('frequentMoments', () => {
  it('waits for enough lapses and check-ins with a context', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [lapse(1, { context: ['stress'] }), lapse(2)],
      checkInContexts: [['stress'], []],
    };
    expect(MIN_EVENTS).toBe(3);
    expect(frequentMoments(facts)).toBeNull();
  });

  it('counts the moments of the lapses and of the check-ins together, most frequent first', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [
        lapse(1, { context: ['stress', 'in-bed-at-night'] }),
        lapse(2, { context: ['stress'] }),
      ],
      checkInContexts: [['boredom', 'stress'], ['in-bed-at-night']],
    };
    expect(frequentMoments(facts)).toEqual({
      counts: [
        { id: 'stress', count: 3 },
        { id: 'in-bed-at-night', count: 2 },
        { id: 'boredom', count: 1 },
      ],
      leading: 'stress',
    });
  });

  it('orders equal counts as the presets and names no leading moment on a tie', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      checkInContexts: [['weekend'], ['stress'], ['weekend', 'stress']],
    };
    expect(frequentMoments(facts)).toEqual({
      counts: [
        { id: 'stress', count: 2 },
        { id: 'weekend', count: 2 },
      ],
      leading: null,
    });
  });

  it('counts a moment once per lapse or check-in', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      checkInContexts: [['stress', 'stress'], ['boredom'], ['boredom']],
    };
    expect(frequentMoments(facts)?.counts[1]).toEqual({ id: 'stress', count: 1 });
  });

  it('keeps the most frequent moments only', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      checkInContexts: [RISK_MOMENT_IDS, ['weekend'], ['weekend']],
    };
    const ranking = frequentMoments(facts);
    expect(ranking?.counts).toHaveLength(TOP_COUNT);
    expect(ranking?.counts[0]).toEqual({ id: 'weekend', count: 3 });
    expect(ranking?.leading).toBe('weekend');
  });
});

describe('frequentPlaces', () => {
  it('waits for enough lapses with a place', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [lapse(1, { place: 'bedroom' }), lapse(2, { place: 'work' }), lapse(3)],
    };
    expect(frequentPlaces(facts)).toBeNull();
  });

  it('counts the places of the lapses', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [
        lapse(1, { place: 'bedroom' }),
        lapse(2, { place: 'work' }),
        lapse(3, { place: 'bedroom' }),
        lapse(4),
      ],
    };
    expect(frequentPlaces(facts)).toEqual({
      counts: [
        { id: 'bedroom', count: 2 },
        { id: 'work', count: 1 },
      ],
      leading: 'bedroom',
    });
  });

  it('names no leading place on a tie', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [
        lapse(1, { place: 'work' }),
        lapse(2, { place: 'bedroom' }),
        lapse(3, { place: 'work' }),
        lapse(4, { place: 'bedroom' }),
      ],
    };
    expect(frequentPlaces(facts)).toEqual({
      counts: [
        { id: 'bedroom', count: 2 },
        { id: 'work', count: 2 },
      ],
      leading: null,
    });
  });
});

describe('riskyHours', () => {
  it('waits for enough events', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [lapse(parisTime(1, 5, 22))],
      urges: [{ startedAt: parisTime(1, 6, 22), outcome: 'held' }],
    };
    expect(riskyHours(facts, paris)).toBeNull();
  });

  it('counts the lapses and the visits by four-hour slot of the local day', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [lapse(parisTime(1, 5, 22, 30)), lapse(parisTime(1, 9, 0, 10))],
      urges: [
        { startedAt: parisTime(1, 6, 23, 59), outcome: 'held' },
        { startedAt: parisTime(1, 7, 20), outcome: null },
        { startedAt: parisTime(1, 8, 13), outcome: 'closed' },
      ],
    };
    expect(riskyHours(facts, paris)).toEqual({ slots: [1, 0, 0, 1, 0, 3], leading: 5 });
  });

  it('leaves out a visit that ended in a lapse, since its lapse is counted', () => {
    const at = parisTime(1, 5, 22);
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [lapse(at), lapse(parisTime(1, 6, 9)), lapse(parisTime(1, 7, 9))],
      urges: [{ startedAt: at - 60_000, outcome: 'lapse' }],
    };
    expect(riskyHours(facts, paris)).toEqual({ slots: [0, 0, 2, 0, 0, 1], leading: 2 });
  });

  it('names no leading slot on a tie', () => {
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [lapse(parisTime(1, 5, 1)), lapse(parisTime(1, 6, 22)), lapse(parisTime(1, 7, 9))],
    };
    expect(riskyHours(facts, paris)?.leading).toBeNull();
  });

  it('reads the hour in the zone it is given, summer time included', () => {
    // 20:30 in Paris on July 1 is 14:30 in New York and 3:30 the next day in Tokyo.
    const at = parisTime(7, 1, 20, 30);
    const facts: StatisticsFacts = { ...NO_FACTS, lapses: [lapse(at), lapse(at), lapse(at)] };
    expect(riskyHours(facts, paris)?.leading).toBe(5);
    expect(riskyHours(facts, newYork)?.leading).toBe(3);
    expect(riskyHours(facts, tokyo)?.leading).toBe(0);
  });

  it('puts every event in one slot', async () => {
    await fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 3 * 365 * MS_PER_DAY }), { minLength: 3 }),
        fc.integer({ min: -12 * 60, max: 14 * 60 }),
        (times, offset) => {
          const facts: StatisticsFacts = { ...NO_FACTS, lapses: times.map((at) => lapse(at)) };
          const hours = riskyHours(facts, fixedOffset(offset));
          return hours?.slots.reduce((sum, count) => sum + count, 0) === times.length;
        },
      ),
    );
  });

  it('counts an event at the last minute of a slot in that slot', () => {
    const at = parisTime(1, 5, 3, 59);
    const facts: StatisticsFacts = {
      ...NO_FACTS,
      lapses: [lapse(at), lapse(at), lapse(at + MS_PER_HOUR)],
    };
    expect(riskyHours(facts, paris)?.slots.slice(0, 2)).toEqual([2, 1]);
  });
});

describe('heldUrges', () => {
  const today = localDayNumber(parisTime(4, 10, 12), paris);
  const held = (startedAt: number): UrgeFact => ({ startedAt, outcome: 'held' });
  const count = (urges: readonly UrgeFact[], day = today, offsetAt = paris) =>
    heldUrges({ ...NO_FACTS, urges }, day, offsetAt);

  it('counts nothing before the first one', () => {
    expect(count([])).toEqual({ total: 0, thisMonth: 0 });
  });

  it('counts only the visits the person said they held', () => {
    expect(
      count([
        held(parisTime(4, 2, 21)),
        { startedAt: parisTime(4, 3, 21), outcome: 'closed' },
        { startedAt: parisTime(4, 4, 21), outcome: 'lapse' },
        { startedAt: parisTime(4, 5, 21), outcome: null },
      ]),
    ).toEqual({ total: 1, thisMonth: 1 });
  });

  it('counts the month of today apart, in the zone it is given', () => {
    // 00:30 on 1 April in Paris is still 31 March in New York, and 1 April last year is another month.
    const urges = [
      held(parisTime(4, 1, 0, 30) - 365 * MS_PER_DAY),
      held(parisTime(3, 31, 23, 30)),
      held(parisTime(4, 1, 0, 30)),
    ];
    expect(count(urges)).toEqual({ total: 3, thisMonth: 1 });
    expect(count(urges, today, newYork)).toEqual({ total: 3, thisMonth: 0 });
  });

  it('counts a visit opened again during the same urge once', () => {
    const at = parisTime(4, 2, 21);
    expect(count([held(at), held(at + URGE_WAVE_MS - 1)]).total).toBe(1);
    expect(count([held(at), held(at + URGE_WAVE_MS)]).total).toBe(2);
    // In whatever order they come, and with an unanswered visit between them.
    expect(
      count([
        held(at + 2 * MS_PER_MINUTE),
        { startedAt: at + MS_PER_MINUTE, outcome: 'closed' },
        held(at),
      ]).total,
    ).toBe(1);
  });

  it('grows by three an hour at most, however often the button is pressed', () => {
    const at = parisTime(4, 2, 21);
    const urges = Array.from({ length: 60 }, (_, minute) => held(at + minute * MS_PER_MINUTE));
    expect(count(urges).total).toBe(3);
  });
});
