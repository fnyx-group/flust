import { inSupportWindow, type LapseRecord } from '@/domain/lapse';
import {
  localDayNumber,
  utcToLocal,
  weekdayOf,
  type UtcOffsetAt,
  type Weekday,
} from '@/domain/local-time';
import type { RiskMomentId } from '@/domain/presets';
import {
  MINUTES_PER_DAY,
  timedRiskMoments,
  type MinuteOfDay,
  type ReminderSettings,
  type TimedMoment,
} from '@/domain/reminders';
import { hardTimes, HOURS_PER_SLOT, SLOT_COUNT, type StatisticsFacts } from '@/domain/statistics';
import type { Timestamp } from '@/domain/time';

// One reminder suggested before the time of the week where lapses and urges come most often (0072).

// A slot of four hours of the local day, as in the statistics, on one weekday, or on any day when
// the weekday is null.
export type HardMoment = { readonly weekday: Weekday | null; readonly slot: number };

export type ReminderSuggestion = {
  readonly moment: HardMoment;
  // What the suggestion states: the weeks, for a weekday, or the days, for any day, that had a lapse
  // or an urge at that time.
  readonly count: number;
  readonly reminder: TimedMoment;
};

// The moments the person said yes or no to, and the local day of the last answer.
export type SuggestionAnswers = {
  readonly answered: readonly HardMoment[];
  readonly day: number | null;
};

export const NO_ANSWERS: SuggestionAnswers = { answered: [], day: null };

// Whole weeks before today, so each weekday comes as many times as another. Older habits may be over.
export const SUGGESTION_WEEKS = 8;
const WINDOW_DAYS = SUGGESTION_WEEKS * 7;

// Half of the weeks: under that, "often" would not be true.
const MIN_WEEKS = 4;
// For a reminder on any day: twice a week on average, over most of the days of the week.
const MIN_DAYS = 16;
const MIN_WEEKDAYS = 4;

const MINUTES_PER_SLOT = HOURS_PER_SLOT * 60;
const MINUTES_BEFORE = 30;
const CLOSE_MINUTES = 60;

// From 4 to 8 in the morning: a reminder before it would come in the night and wake the person up.
const SLOT_WITHOUT_REMINDER = 1;

export type SuggestionInput = {
  readonly facts: StatisticsFacts;
  readonly settings: ReminderSettings;
  readonly riskMoments: readonly RiskMomentId[];
  readonly answers: SuggestionAnswers;
  readonly latestLapse: LapseRecord | null;
};

// Nothing in the hours after a lapse is logged, nor while the reminder of an earlier suggestion is on.
// After an answer, nothing until every day it was based on is out of the window: another suggestion
// then comes from other days. A time once answered for is not suggested again in a wider or a narrower form.
export function suggestReminder(
  input: SuggestionInput,
  now: Timestamp,
  offsetAt: UtcOffsetAt,
): ReminderSuggestion | null {
  const { facts, settings, riskMoments, answers, latestLapse } = input;
  if (settings.harderHours?.on === true || inSupportWindow(latestLapse, now)) return null;
  const today = localDayNumber(now, offsetAt);
  if (answers.day !== null && today - answers.day <= WINDOW_DAYS) return null;
  const hard = hardDays(facts, today, offsetAt);
  for (const suggestion of [onOneWeekday(hard), onAnyDay(hard)]) {
    if (
      suggestion !== null &&
      !answers.answered.some((moment) => sameTime(moment, suggestion.moment)) &&
      !alreadyReminded(suggestion.reminder, settings, riskMoments)
    ) {
      return suggestion;
    }
  }
  return null;
}

export function withAnswer(
  answers: SuggestionAnswers,
  { moment }: ReminderSuggestion,
  today: number,
): SuggestionAnswers {
  return { answered: [...answers.answered, moment], day: today };
}

// `week` counts back from yesterday, by seven days.
type HardDay = { readonly day: number; readonly week: number; readonly slot: number };

// One entry for each slot of a day that had a lapse or an urge, however many, so that one bad evening
// counts once. Today is not over, and a day to come was logged with the clock ahead.
function hardDays(facts: StatisticsFacts, today: number, offsetAt: UtcOffsetAt): HardDay[] {
  const found = new Map<string, HardDay>();
  for (const time of hardTimes(facts)) {
    const day = localDayNumber(time, offsetAt);
    if (day < today - WINDOW_DAYS || day >= today) continue;
    const slot = Math.floor(utcToLocal(time, offsetAt).hour / HOURS_PER_SLOT);
    found.set(`${day} ${slot}`, { day, week: Math.floor((today - 1 - day) / 7), slot });
  }
  return [...found.values()];
}

function onOneWeekday(hard: readonly HardDay[]): ReminderSuggestion | null {
  const leader = leading(hard, ({ day, slot }) => weekdayOf(day) * SLOT_COUNT + slot);
  const [first] = leader;
  // The same weekday on two days is two weeks.
  if (first === undefined || leader.length < MIN_WEEKS) return null;
  return suggestionFor({ weekday: weekdayOf(first.day), slot: first.slot }, leader.length);
}

function onAnyDay(hard: readonly HardDay[]): ReminderSuggestion | null {
  const leader = leading(hard, ({ slot }) => slot);
  const [first] = leader;
  if (first === undefined || leader.length < MIN_DAYS) return null;
  const weeks = new Set(leader.map(({ week }) => week));
  const weekdays = new Set(leader.map(({ day }) => weekdayOf(day)));
  if (weeks.size < MIN_WEEKS || weekdays.size < MIN_WEEKDAYS) return null;
  return suggestionFor({ weekday: null, slot: first.slot }, leader.length);
}

// The largest group, when it is alone at the top and holds at least half of everything: spread over
// more times than that, no single one deserves a reminder.
function leading(hard: readonly HardDay[], groupOf: (entry: HardDay) => number): HardDay[] {
  const groups = new Map<number, HardDay[]>();
  for (const entry of hard) {
    const group = groupOf(entry);
    groups.set(group, [...(groups.get(group) ?? []), entry]);
  }
  const [first = [], second = []] = [...groups.values()].sort((a, b) => b.length - a.length);
  return first.length > second.length && first.length * 2 >= hard.length ? first : [];
}

function suggestionFor(moment: HardMoment, count: number): ReminderSuggestion | null {
  if (moment.slot === SLOT_WITHOUT_REMINDER) return null;
  const minute = moment.slot * MINUTES_PER_SLOT - MINUTES_BEFORE;
  if (minute >= 0) return { moment, count, reminder: { weekday: moment.weekday, minute } };
  // Before midnight, so the evening of the day before.
  const weekday = moment.weekday === null ? null : dayBefore(moment.weekday);
  return { moment, count, reminder: { weekday, minute: minute + MINUTES_PER_DAY } };
}

// Local day 3, 1970-01-04, was a Sunday, the weekday 1, so local day 2 is the day before it.
export function dayBefore(weekday: Weekday): Weekday {
  return weekdayOf(weekday + 1);
}

// The same hours, on the same weekday or with any day on either side: an answer for Sunday evenings is
// one for every evening too, and the reverse.
function sameTime(a: HardMoment, b: HardMoment): boolean {
  return a.slot === b.slot && (a.weekday === null || b.weekday === null || a.weekday === b.weekday);
}

// The short way round the clock, so that 23:30 and 00:05 are 35 minutes apart.
function minutesApart(a: MinuteOfDay, b: MinuteOfDay): number {
  const apart = Math.abs(a - b);
  return Math.min(apart, MINUTES_PER_DAY - apart);
}

// Whether a reminder that is on already comes for that time: one for a risk moment from an hour before
// the new one to the end of the slot, or the check-in within an hour of it.
function alreadyReminded(
  reminder: TimedMoment,
  settings: ReminderSettings,
  riskMoments: readonly RiskMomentId[],
): boolean {
  const { checkIn, riskHours } = settings;
  if (checkIn.on && minutesApart(checkIn.minute, reminder.minute) < CLOSE_MINUTES) return true;
  if (!riskHours) return false;
  return timedRiskMoments(riskMoments).some(({ weekday, minute }) => {
    const after = minute - reminder.minute;
    return (
      (weekday === null || weekday === reminder.weekday) &&
      after >= -CLOSE_MINUTES &&
      after < MINUTES_BEFORE + MINUTES_PER_SLOT
    );
  });
}
