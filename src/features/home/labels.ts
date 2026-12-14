import type { TFunction } from 'i18next';

import type { Rank, RankStanding } from '@/domain/ranks';
import { remainingParts, type StreakDisplay } from '@/domain/streak';
import { rankName, rankTitle, sealYearText } from '@/features/shared/rank-labels';
import { spokenHoursMinutes, spokenStreak } from '@/features/shared/streak-labels';

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

export type CounterParts = {
  readonly number: string;
  readonly unit: string;
  // The minutes after the hours, on a quieter line, or null.
  readonly rest: string | null;
};

// The counter as it is drawn in its ring: "7", "heures", "et 40 min". The width test measures the
// number.
export function counterParts(t: TFunction, display: StreakDisplay): CounterParts {
  if (display.unit === 'days') {
    return {
      number: String(display.days),
      unit: t('home.streak.dayUnit', { count: display.days }),
      rest: null,
    };
  }
  return {
    number: String(display.hours),
    unit: t('home.streak.hourUnit', { count: display.hours }),
    rest: display.minutes === 0 ? null : t('home.streak.minutesRest', { count: display.minutes }),
  };
}

// What a screen reader says for the counter: "Current streak, 7 hours 40 minutes".
export function spokenCounter(t: TFunction, display: StreakDisplay): string {
  return t('home.streak.spoken', { value: spokenStreak(t, display) });
}

export type RankLineText = {
  readonly rank: Rank;
  readonly unlocked: boolean;
  readonly name: string;
  // Whether the seal mark follows the name.
  readonly sealed: boolean;
  readonly detail: string;
  // The line is a single button, so its one label says everything on it, in full words.
  readonly spokenLabel: string;
};

// Before day one the line shows the first rank, locked, and the time left to it.
export function rankLineText(t: TFunction, standing: RankStanding): RankLineText {
  if (standing.status === 'pending') {
    const left = remainingParts(standing.msLeft);
    const firstName = rankName(t, standing.first);
    const name = t('home.rank.first');
    const detail = t('home.rank.firstIn', {
      name: firstName,
      time: t('home.rank.shortTime', { hours: left.hours, minutes: twoDigits(left.minutes) }),
    });
    const spokenDetail = t('home.rank.firstIn', {
      name: firstName,
      time: spokenHoursMinutes(t, left),
    });
    return {
      rank: standing.first,
      unlocked: false,
      name,
      sealed: false,
      detail,
      spokenLabel: t('home.rank.spoken', { name, detail: spokenDetail }),
    };
  }
  const title = rankTitle(t, standing.current, standing.seal?.year ?? null);
  const target = nextTarget(t, standing);
  const detail = t('home.rank.nextIn', { name: target.name, count: target.daysLeft });
  const spokenDetail = t('home.rank.nextIn', { name: target.spoken, count: target.daysLeft });
  return {
    rank: standing.current,
    unlocked: true,
    name: title.name,
    sealed: title.sealed,
    detail,
    spokenLabel: t('home.rank.spoken', { name: title.spoken, detail: spokenDetail }),
  };
}

// The circle in the home header, "Cercle de l'Ombre", or "Premier jour" before the first rank.
export function headerCircle(
  t: TFunction,
  standing: RankStanding,
): { readonly text: string; readonly circle: Rank['circle'] | null } {
  if (standing.status === 'pending') return { text: t('home.firstDay'), circle: null };
  const { circle } = standing.current;
  return { text: t(`ranks.circleNames.${circle}`), circle };
}

// "Quote of the day, text, Seneca".
export function spokenQuote(t: TFunction, text: string, author: string | null): string {
  return author === null
    ? t('home.quote.spoken', { text })
    : t('home.quote.spokenWithAuthor', { text, author });
}

export type NextTarget = {
  // "Mage blanc", or "An III" for the next yearly seal.
  readonly name: string;
  readonly spoken: string;
  readonly daysLeft: number;
  readonly threshold: number;
};

// What the total counts toward: the next rank, or once every rank is unlocked, the next seal.
export function nextTarget(
  t: TFunction,
  standing: Extract<RankStanding, { status: 'ranked' }>,
): NextTarget {
  if (standing.next !== null) {
    const name = rankName(t, standing.next);
    const { threshold } = standing.next;
    return { name, spoken: name, daysLeft: threshold - standing.totalCleanDays, threshold };
  }
  const { nextYear, daysLeft } = standing.seal;
  const year = sealYearText(t, nextYear);
  return {
    name: year.text,
    spoken: year.spoken,
    daysLeft,
    threshold: standing.totalCleanDays + daysLeft,
  };
}
