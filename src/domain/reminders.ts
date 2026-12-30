import { isOneOf } from '@/domain/guards';
import type { Journey } from '@/domain/journey';
import type { LapseRecord } from '@/domain/lapse';
import {
  dateOfDay,
  localDayNumber,
  localToUtc,
  utcToLocal,
  weekdayOf,
  type LocalDateTime,
  type UtcOffsetAt,
  type Weekday,
} from '@/domain/local-time';
import type { RiskMomentId } from '@/domain/presets';
import { nextRankAt, nextSealAt, type RankId } from '@/domain/ranks';
import { MS_PER_HOUR, type Timestamp } from '@/domain/time';

export const REMINDER_KINDS = ['check-in', 'risk-hours', 'rank', 'return'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];
export const isReminderKind = isOneOf(REMINDER_KINDS);

// Minutes since local midnight.
export type MinuteOfDay = number;

export const MINUTES_PER_DAY = 24 * 60;

// A time of the week. A weekday of null means every day.
export type TimedMoment = { readonly weekday: Weekday | null; readonly minute: MinuteOfDay };

export type ReminderSettings = {
  readonly checkIn: { readonly on: boolean; readonly minute: MinuteOfDay };
  readonly riskHours: boolean;
  readonly ranks: boolean;
  // The reminder that the statistics suggested and the person accepted (0072), null before any.
  readonly harderHours: (TimedMoment & { readonly on: boolean }) | null;
  // The local day the check-in reminder was last turned on. Before any check-in, spacing counts
  // from the day before it, so the first evening is reminded.
  readonly checkInSince: number | null;
};

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  checkIn: { on: false, minute: 21 * 60 },
  riskHours: false,
  ranks: false,
  harderHours: null,
  checkInSince: null,
};

export function isMinuteOfDay(value: unknown): value is MinuteOfDay {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) < MINUTES_PER_DAY;
}

export function anyReminderOn(settings: ReminderSettings): boolean {
  return (
    settings.checkIn.on || settings.riskHours || settings.ranks || settings.harderHours?.on === true
  );
}

// Every reminder off, kept that way until each is turned on again, such as when notifications
// are no longer allowed. The check-in counts from the day it is turned on again.
export function allRemindersOff(settings: ReminderSettings): ReminderSettings {
  return {
    checkIn: { ...settings.checkIn, on: false },
    riskHours: false,
    ranks: false,
    harderHours: settings.harderHours === null ? null : { ...settings.harderHours, on: false },
    checkInSince: null,
  };
}

export function setCheckInReminder(
  settings: ReminderSettings,
  on: boolean,
  today: number,
): ReminderSettings {
  return {
    ...settings,
    checkIn: { ...settings.checkIn, on },
    checkInSince: on && !settings.checkIn.on ? today : settings.checkInSince,
  };
}

// The hours before this one belong to the night of the evening before, as in the statistics.
const NIGHT_END: MinuteOfDay = 4 * 60;
const EVENING_START: MinuteOfDay = 18 * 60;

// The same reminder at another time. A weekly one stays with its night: from Saturday at 23:30 to a
// quarter past midnight, it goes to Sunday, and back. Between the day and the night, it keeps its
// weekday: a Sunday morning moved to 03:30 is still on Sunday.
export function movedTo(moment: TimedMoment, minute: MinuteOfDay): TimedMoment {
  const { weekday } = moment;
  if (weekday === null) return { weekday, minute };
  let daysLater = 0;
  if (moment.minute >= EVENING_START && minute < NIGHT_END) daysLater = 1;
  if (moment.minute < NIGHT_END && minute >= EVENING_START) daysLater = -1;
  // Local day 3, 1970-01-04, was a Sunday, the weekday 1.
  return { weekday: weekdayOf(weekday + 2 + daysLater), minute };
}

// Risk moments with a time of their own. The others, such as stress, have no hour to remind
// before.
const SATURDAY: Weekday = 7;

const TIMED_RISK_MOMENTS: Partial<Record<RiskMomentId, TimedMoment>> = {
  'in-bed-at-night': { weekday: null, minute: 22 * 60 + 30 },
  weekend: { weekday: SATURDAY, minute: 10 * 60 },
};

export function timedRiskMoments(moments: readonly RiskMomentId[]): TimedMoment[] {
  return moments.flatMap((moment) => TIMED_RISK_MOMENTS[moment] ?? []);
}

export function hasTimedRiskMoment(moments: readonly RiskMomentId[]): boolean {
  return timedRiskMoments(moments).length > 0;
}

export type PlannedReminder = {
  readonly kind: ReminderKind;
  readonly at: Timestamp;
  readonly local: LocalDateTime;
  // A floating reminder keeps its wall time when the time zone changes; a fixed one keeps its
  // instant, like the moment a rank is reached.
  readonly floating: boolean;
};

export type ReminderPlanInput = {
  readonly settings: ReminderSettings;
  readonly riskMoments: readonly RiskMomentId[];
  // Local days that have a check-in. Only the latest matters, so a recent window is enough.
  readonly checkInDays: readonly number[];
  readonly journey: Journey | null;
  readonly unlockedRanks: readonly RankId[];
  // The highest yearly seal announced: once every rank is unlocked, the reminder is for the next.
  readonly announcedSeal: number;
  readonly latestLapse: LapseRecord | null;
};

// Gaps in local days. Check-ins count from the last check-in; the others from today, the day
// the plan is made, which is a day the app was opened.
const CHECK_IN_GAPS = [1, 2, 3, 5, 7];
const LAST_CHECK_IN_GAP = 7;
const OPENED_GAPS = [0, 1, 2, 4];
export const RETURN_GAP_DAYS = 7;

const RETURN_MINUTE: MinuteOfDay = 19 * 60;
const RANK_EARLIEST: MinuteOfDay = 9 * 60;
const RANK_LATEST: MinuteOfDay = 22 * 60;
const HOURS_AFTER_LAPSE_MS = 6 * MS_PER_HOUR;

// Every reminder until the return message, planned at once. Nothing runs in the background, so
// the list already holds the spacing: if the app is never opened again it runs out, ends with
// the return message, and flust stays silent. Opening the app plans again from that day.
//
// The weekly reminder accepted from the statistics takes the place of the return message when both
// are for the same day. After that message, it would never come for someone who opens flust once a
// week, on that day and after its time.
export function planReminders(
  input: ReminderPlanInput,
  now: Timestamp,
  offsetAt: UtcOffsetAt,
): PlannedReminder[] {
  const { settings } = input;
  if (!anyReminderOn(settings)) return [];
  const today = localDayNumber(now, offsetAt);
  const returnDay = today + RETURN_GAP_DAYS;
  const returnMinute = settings.checkIn.on ? settings.checkIn.minute : RETURN_MINUTE;
  const back = at(returnDay, returnMinute, 'return', true, offsetAt);
  if (back === null) return [];
  const harder = settings.harderHours?.on === true ? [settings.harderHours] : [];
  const harderHours = momentReminders(harder, today, now, offsetAt);
  const last =
    harderHours.find((reminder) => localDayNumber(reminder.at, offsetAt) >= returnDay) ?? back;
  const end = Math.min(back.at, last.at);
  const risk = settings.riskHours ? timedRiskMoments(input.riskMoments) : [];
  const others = [
    ...checkInReminders(input, today, offsetAt),
    ...oneForEachTime([...momentReminders(risk, today, now, offsetAt), ...harderHours]),
    ...present(rankReminder(input, now, offsetAt)),
  ].filter((reminder) => reminder.at > now && reminder.at < end);
  return [...others, last].sort((a, b) => a.at - b.at);
}

function checkInReminders(
  { settings, checkInDays }: ReminderPlanInput,
  today: number,
  offsetAt: UtcOffsetAt,
): PlannedReminder[] {
  if (!settings.checkIn.on) return [];
  // Turned on while the clock was ahead, it would wait for a day still to come.
  const since = Math.min(settings.checkInSince ?? today, today) - 1;
  const latest = Math.max(since, ...checkInDays.filter((day) => day <= today));
  // Once the spacing from the last check-in has run out, an open starts it again from today, so
  // someone who opens the app without checking in still gets the evening reminder.
  const anchor = latest + LAST_CHECK_IN_GAP < today ? today - 1 : latest;
  return CHECK_IN_GAPS.map((gap) => anchor + gap)
    .filter((day) => day >= today && !checkInDays.includes(day))
    .flatMap((day) => present(at(day, settings.checkIn.minute, 'check-in', true, offsetAt)));
}

// The risk moments, and the reminder accepted from the statistics, which comes with the same text and
// the same spacing.
//
// A daily moment comes on the days spaced from today. A weekly one is already sparse: it comes once,
// the next time it is still to come.
function momentReminders(
  moments: readonly TimedMoment[],
  today: number,
  now: Timestamp,
  offsetAt: UtcOffsetAt,
): PlannedReminder[] {
  return moments.flatMap(({ weekday, minute }) => {
    const on = (day: number) => present(at(day, minute, 'risk-hours', true, offsetAt));
    if (weekday === null) return OPENED_GAPS.flatMap((gap) => on(today + gap));
    return nextDays(today, weekday)
      .flatMap(on)
      .filter((reminder) => reminder.at > now)
      .slice(0, 1);
  });
}

function oneForEachTime(reminders: readonly PlannedReminder[]): PlannedReminder[] {
  return [...new Map(reminders.map((reminder) => [reminder.at, reminder])).values()];
}

// Up to the day of the return message, which is today's weekday again: once today's time has
// passed, that one is next.
function nextDays(today: number, weekday: Weekday): number[] {
  return Array.from({ length: RETURN_GAP_DAYS + 1 }, (_, gap) => today + gap).filter(
    (day) => weekdayOf(day) === weekday,
  );
}

// No rank reminder in the hours after a lapse, when home holds the unlock screen too, nor at
// night: it waits for the morning. Once every rank is unlocked, it is for the next yearly seal.
function rankReminder(
  { settings, journey, unlockedRanks, announcedSeal, latestLapse }: ReminderPlanInput,
  now: Timestamp,
  offsetAt: UtcOffsetAt,
): PlannedReminder | null {
  if (!settings.ranks || journey === null) return null;
  const reached =
    nextRankAt(journey, unlockedRanks, now) ??
    nextSealAt(journey, unlockedRanks, announcedSeal, now);
  if (reached === null) return null;
  const held =
    latestLapse === null || latestLapse.recordedAt === null
      ? reached
      : Math.max(reached, latestLapse.recordedAt + HOURS_AFTER_LAPSE_MS);
  const moment = awake(held, offsetAt);
  if (moment === null || moment <= now) return null;
  return { kind: 'rank', at: moment, local: utcToLocal(moment, offsetAt), floating: false };
}

function awake(moment: Timestamp, offsetAt: UtcOffsetAt): Timestamp | null {
  const local = utcToLocal(moment, offsetAt);
  const minute = local.hour * 60 + local.minute;
  if (minute >= RANK_EARLIEST && minute < RANK_LATEST) return moment;
  const day = localDayNumber(moment, offsetAt) + (minute >= RANK_LATEST ? 1 : 0);
  return at(day, RANK_EARLIEST, 'rank', false, offsetAt)?.at ?? null;
}

function at(
  day: number,
  minute: MinuteOfDay,
  kind: ReminderKind,
  floating: boolean,
  offsetAt: UtcOffsetAt,
): PlannedReminder | null {
  const local = { ...dateOfDay(day), hour: Math.floor(minute / 60), minute: minute % 60 };
  const utc = localToUtc(local, offsetAt);
  if (!utc.ok) return null;
  // A wall time skipped by a clock change moves forward, so the stored wall time is the real one.
  return { kind, at: utc.value, local: utcToLocal(utc.value, offsetAt), floating };
}

function present(reminder: PlannedReminder | null): PlannedReminder[] {
  return reminder === null ? [] : [reminder];
}

export function hourAndMinute(minute: MinuteOfDay): { hour: number; minute: number } {
  return { hour: Math.floor(minute / 60), minute: minute % 60 };
}
