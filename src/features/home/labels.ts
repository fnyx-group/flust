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
  // On a quieter line: the minutes after the hours, or that the days have no lapse between them.
  readonly under: string;
};

// The counter as it is drawn: "7", "heures", then "et 40 min" or "sans interruption". Just
// after a lapse it says "et 0 min": nothing has gone on yet.
export function counterParts(t: TFunction, display: StreakDisplay): CounterParts {
  if (display.unit === 'days') {
    return {
      number: String(display.days),
      unit: t('home.streak.dayUnit', { count: display.days }),
      under: t('home.streak.noBreak'),
    };
  }
  return {
    number: String(display.hours),
    unit: t('home.streak.hourUnit', { count: display.hours }),
    under:
      display.minutes === 0 && display.hours > 0
        ? t('home.streak.noBreak')
        : t('home.streak.minutesRest', { count: display.minutes }),
  };
}

// What a screen reader says for the counter: "Current streak, 7 hours 40 minutes".
export function spokenCounter(t: TFunction, display: StreakDisplay): string {
  return t('home.streak.spoken', { value: spokenStreak(t, display) });
}

export type FirstRankText = {
  readonly name: string;
  readonly detail: string;
  // In full words.
  readonly spokenLabel: string;
};

// Before day one, home and the ranks tab show the first rank, locked, and the time left to it.
export function firstRankText(
  t: TFunction,
  { first, msLeft }: Extract<RankStanding, { status: 'pending' }>,
): FirstRankText {
  const left = remainingParts(msLeft);
  const firstName = rankName(t, first);
  const name = t('home.rank.first');
  const spokenDetail = t('home.rank.firstIn', {
    name: firstName,
    time: spokenHoursMinutes(t, left),
  });
  return {
    name,
    detail: t('home.rank.firstIn', {
      name: firstName,
      time: t('home.rank.shortTime', { hours: left.hours, minutes: twoDigits(left.minutes) }),
    }),
    spokenLabel: t('home.rank.spoken', { name, detail: spokenDetail }),
  };
}

export type HomeRankText = FirstRankText & {
  readonly rank: Rank;
  readonly unlocked: boolean;
  // Whether the seal mark follows the name.
  readonly sealed: boolean;
  // "Cercle du Passage", or "Premier jour" before the first rank.
  readonly circle: string;
};

// The row of the rank on home: the rank, its circle, and the total clean days out of those of the
// next rank or seal. The row is a single button, so its one label says everything on it.
export function homeRankText(t: TFunction, standing: RankStanding): HomeRankText {
  if (standing.status === 'pending') {
    const text = firstRankText(t, standing);
    return {
      ...text,
      rank: standing.first,
      unlocked: false,
      sealed: false,
      circle: t('home.firstDay'),
    };
  }
  const title = rankTitle(t, standing.current, standing.seal?.year ?? null);
  const target = nextTarget(t, standing);
  const circle = t(`ranks.circleNames.${standing.current.circle}`);
  const detailOf = (name: string) =>
    t('home.rank.progress', {
      count: standing.totalCleanDays,
      threshold: target.threshold,
      name,
    });
  return {
    rank: standing.current,
    unlocked: true,
    name: title.name,
    sealed: title.sealed,
    circle,
    detail: detailOf(target.name),
    spokenLabel: t('ranks.screen.spoken', {
      name: title.spoken,
      circle,
      detail: detailOf(target.spoken),
    }),
  };
}

// "Quote of the day, text, Seneca".
export function spokenQuote(t: TFunction, text: string, author: string | null): string {
  return author === null
    ? t('home.quote.spoken', { text })
    : t('home.quote.spokenWithAuthor', { text, author });
}

export type NextTarget = {
  // "Écume", or "An III" for the next yearly seal.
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
