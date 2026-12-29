import type { Journey } from '@/domain/journey';
import {
  dateOfDay,
  localDayNumber,
  monthGrid,
  utcToLocal,
  type UtcOffsetAt,
  type Weekday,
} from '@/domain/local-time';
import { PLACE_IDS, RISK_MOMENT_IDS, type PlaceId, type RiskMomentId } from '@/domain/presets';
import { isClockBehind, streakSegments } from '@/domain/streak';
import { elapsedMs, MS_PER_DAY, MS_PER_MINUTE, type Timestamp } from '@/domain/time';
import { URGE_WAVE_MS, type UrgeOutcome } from '@/domain/urge';
import { dayStatus, journeyDays, type WeekDayStatus } from '@/domain/week';

// The statistics are computed on the device from what is already stored: the journey, the
// lapses with their place and context, the visits to the emergency screen and the context of the
// check-ins. The journal is never read (0059).

export type LapseFact = {
  readonly at: Timestamp;
  readonly place: PlaceId | null;
  readonly context: readonly RiskMomentId[];
};

// Null when the visit never ended, after the app was stopped on the emergency screen.
export type UrgeFact = { readonly startedAt: Timestamp; readonly outcome: UrgeOutcome | null };

export type StatisticsFacts = {
  readonly lapses: readonly LapseFact[];
  readonly urges: readonly UrgeFact[];
  readonly checkInContexts: readonly (readonly RiskMomentId[])[];
};

// Below this many events, a ranking or a time of day would say more about chance than about the
// person, so the screen waits.
export const MIN_EVENTS = 3;

// The most frequent contexts and places shown, so the list stays short.
export const TOP_COUNT = 5;

export const HOURS_PER_SLOT = 4;
export const SLOT_COUNT = 24 / HOURS_PER_SLOT;

export type CalendarDayStatus = WeekDayStatus | 'future';

// `day` is a local day number, `date` its day of the month.
export type CalendarDay = {
  readonly day: number;
  readonly date: number;
  readonly status: CalendarDayStatus;
};

export type YearMonth = { readonly year: number; readonly month: number };

export type CalendarMonth = {
  // Weeks of seven cells from the first weekday, null outside the month.
  readonly cells: readonly (CalendarDay | null)[];
  readonly cleanDays: number;
};

// The months the calendar can show: from the month of the journey's first local day to the
// current month. A clock set before the start shows the current month only.
export function calendarMonths(
  journey: Journey,
  today: number,
  offsetAt: UtcOffsetAt,
): { readonly first: YearMonth; readonly last: YearMonth } {
  const firstDay = Math.min(localDayNumber(journey.start, offsetAt), today);
  return { first: yearMonthOf(firstDay), last: yearMonthOf(today) };
}

// Days up to today follow the week strip's rule; days after it are not counted yet. Only clean
// days are counted, so today and the days with a lapse are never shown as missing.
export function calendarMonth(
  journey: Journey,
  { year, month }: YearMonth,
  firstWeekday: Weekday,
  today: number,
  offsetAt: UtcOffsetAt,
): CalendarMonth {
  const days = journeyDays(journey, offsetAt);
  const firstOfMonth = Math.floor(Date.UTC(year, month - 1, 1) / MS_PER_DAY);
  const cells = monthGrid(year, month, firstWeekday).map((date): CalendarDay | null => {
    if (date === null) return null;
    const day = firstOfMonth + date - 1;
    const status = day > today ? 'future' : dayStatus(day, today, days);
    return { day, date, status };
  });
  const cleanDays = cells.filter((cell) => cell?.status === 'clean').length;
  return { cells, cleanDays };
}

function yearMonthOf(day: number): YearMonth {
  const { year, month } = dateOfDay(day);
  return { year, month };
}

// `end` is null for the streak in progress.
export type PastStreak = {
  readonly start: Timestamp;
  readonly end: Timestamp | null;
  readonly ms: number;
};

// The streak in progress first, then the earlier ones, latest first. An earlier streak shorter
// than a minute, between two lapses logged one after the other, says nothing and is left out. So is
// the one in progress while the phone's time is before its start.
export function streakHistory(journey: Journey, now: Timestamp): PastStreak[] {
  const segments = streakSegments(journey, now);
  const last = segments.length - 1;
  return segments
    .map((segment, index) => ({
      start: segment.start,
      end: index === last ? null : segment.end,
      ms: elapsedMs(segment.start, segment.end),
    }))
    .filter(({ end, ms }) => (end === null ? !isClockBehind(journey, now) : ms >= MS_PER_MINUTE))
    .reverse();
}

export type Count<Id> = { readonly id: Id; readonly count: number };

// `leading` is the id that comes strictly most often, null on a tie at the top.
export type Ranking<Id> = { readonly counts: readonly Count<Id>[]; readonly leading: Id | null };

// The risk moments of the lapses and of the check-ins together, since both use the same presets.
// Null until MIN_EVENTS lapses or check-ins have a context.
export function frequentMoments(facts: StatisticsFacts): Ranking<RiskMomentId> | null {
  const contexts = [...facts.lapses.map((lapse) => lapse.context), ...facts.checkInContexts]
    .map((context) => [...new Set(context)])
    .filter((context) => context.length > 0);
  if (contexts.length < MIN_EVENTS) return null;
  return ranking(contexts.flat(), RISK_MOMENT_IDS);
}

// The places of the lapses. Null until MIN_EVENTS lapses have a place.
export function frequentPlaces(facts: StatisticsFacts): Ranking<PlaceId> | null {
  const places = facts.lapses.flatMap((lapse) => (lapse.place === null ? [] : [lapse.place]));
  if (places.length < MIN_EVENTS) return null;
  return ranking(places, PLACE_IDS);
}

// Sorted by count, then in the order of the presets, so equal counts always come out the same.
function ranking<Id extends string>(ids: readonly Id[], order: readonly Id[]): Ranking<Id> {
  const counts = order
    .map((id) => ({ id, count: ids.filter((other) => other === id).length }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);
  const [first, second] = counts;
  const leading = first !== undefined && first.count > (second?.count ?? 0) ? first.id : null;
  return { counts: counts.slice(0, TOP_COUNT), leading };
}

// `slots` counts the events of each four-hour slot of the local day, from midnight. `leading` is
// the index of the slot with strictly the most events, null on a tie.
export type RiskyHours = { readonly slots: readonly number[]; readonly leading: number | null };

// The lapses and the starts of the visits to the emergency screen. A visit that ended in a lapse is
// left out, since its lapse is counted already.
export function hardTimes(facts: StatisticsFacts): Timestamp[] {
  return [
    ...facts.lapses.map((lapse) => lapse.at),
    ...facts.urges.filter((urge) => urge.outcome !== 'lapse').map((urge) => urge.startedAt),
  ];
}

// The hard times by local hour. Lapses and visits store no UTC offset (0016), so their hour is read
// with today's offset rules, as the week strip reads their day. Check-ins have no hour (0018). Null
// until there are MIN_EVENTS events.
export function riskyHours(facts: StatisticsFacts, offsetAt: UtcOffsetAt): RiskyHours | null {
  const times = hardTimes(facts);
  if (times.length < MIN_EVENTS) return null;
  const slots = Array.from({ length: SLOT_COUNT }, () => 0);
  for (const time of times) {
    const slot = Math.floor(utcToLocal(time, offsetAt).hour / HOURS_PER_SLOT);
    slots[slot] = (slots[slot] ?? 0) + 1;
  }
  const most = Math.max(...slots);
  const leading = slots.filter((count) => count === most).length === 1 ? slots.indexOf(most) : null;
  return { slots, leading };
}

export type HeldUrges = { readonly total: number; readonly thisMonth: number };

// The visits the person ended with "I held on". One left without an answer is neither held nor lost,
// and is not counted. A visit opened less than the length of an urge after the last one counted is the
// same urge, such as one opened again by mistake, so the count grows by three an hour at most. The
// person is taken at their word: a short visit counts, and so does one followed by a lapse.
export function heldUrges(facts: StatisticsFacts, today: number, offsetAt: UtcOffsetAt): HeldUrges {
  const held = facts.urges
    .filter((urge) => urge.outcome === 'held')
    .map((urge) => urge.startedAt)
    .sort((a, b) => a - b);
  const counted: Timestamp[] = [];
  for (const startedAt of held) {
    const last = counted.at(-1);
    if (last === undefined || startedAt - last >= URGE_WAVE_MS) counted.push(startedAt);
  }
  const month = yearMonthOf(today);
  const thisMonth = counted.filter((startedAt) => {
    const local = utcToLocal(startedAt, offsetAt);
    return local.year === month.year && local.month === month.month;
  }).length;
  return { total: counted.length, thisMonth };
}
