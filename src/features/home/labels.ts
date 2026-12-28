import type { TFunction } from 'i18next';

import type { Rank, RankStanding } from '@/domain/ranks';
import { remainingParts, type CurrentStreak, type StreakDisplay } from '@/domain/streak';
import { rankName, rankTitle, sealYearText } from '@/features/shared/rank-labels';
import {
  isFirstMinute,
  shortHoursMinutes,
  spokenHoursMinutes,
  spokenStreak,
} from '@/features/shared/streak-labels';

// A number and its unit, or in the first minute a phrase, which has neither.
export type CounterParts = (
  { readonly number: string; readonly unit: string } | { readonly phrase: string }
) & {
  // On a quieter line: the minutes after the hours, or that the days have no lapse between them.
  readonly under: string;
};

// The counter as it is drawn: "7", "heures", then "et 40 min" or "sans interruption". Under an hour
// it counts minutes, and never shows a zero: the first one says "Moins d'une minute", or "Ça commence"
// when nothing came before. Null when the phone's time is too wrong to count.
export function currentParts(t: TFunction, streak: CurrentStreak): CounterParts | null {
  if (streak.unit === 'clock-behind') return null;
  if (streak.unit !== 'starting') return counterParts(t, streak);
  return {
    phrase: t('home.streak.starting.text'),
    under: t('home.streak.starting.under'),
  };
}

export function counterParts(t: TFunction, display: StreakDisplay): CounterParts {
  if (display.unit === 'days') {
    return {
      number: String(display.days),
      unit: t('home.streak.dayUnit', { count: display.days }),
      under: t('home.streak.noBreak'),
    };
  }
  if (display.hours === 0) {
    if (isFirstMinute(display)) {
      return {
        phrase: t('home.streak.lessThanMinute'),
        // Its line stays, so that nothing moves a minute later.
        under: ' ',
      };
    }
    return {
      number: String(display.minutes),
      unit: t('home.streak.minuteUnit', { count: display.minutes }),
      under: t('home.streak.noBreak'),
    };
  }
  return {
    number: String(display.hours),
    unit: t('home.streak.hourUnit', { count: display.hours }),
    under:
      display.minutes === 0
        ? t('home.streak.noBreak')
        : t('home.streak.minutesRest', { count: display.minutes }),
  };
}

// What a screen reader says for the counter: "Current streak, 7 hours 40 minutes".
export function spokenCounter(t: TFunction, streak: CurrentStreak): string {
  if (streak.unit === 'clock-behind') return t('home.streak.clockBehind');
  const value = streak.unit === 'starting' ? t('units.lessThanMinute') : spokenStreak(t, streak);
  return t('home.streak.spoken', { value });
}

export type FirstRankText = {
  readonly name: string;
  readonly detail: string;
  // In full words.
  readonly spokenLabel: string;
};

// Before day one, home and the journey tab show the first rank, locked, and the time left to it.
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
      time: shortHoursMinutes(t, left),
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
  // A rank can be kept without a whole day left, after a lapse earlier than the last days.
  const detailOf = (name: string) =>
    standing.totalCleanDays === 0
      ? t('home.rank.next', { name, count: target.threshold })
      : t('home.rank.progress', {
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

type NextTarget = {
  // "Écume", or "An III" for the next yearly seal.
  readonly name: string;
  readonly spoken: string;
  readonly threshold: number;
};

// What the total counts toward: the next rank, or once every rank is unlocked, the next seal.
function nextTarget(
  t: TFunction,
  standing: Extract<RankStanding, { status: 'ranked' }>,
): NextTarget {
  if (standing.next !== null) {
    const name = rankName(t, standing.next);
    const { threshold } = standing.next;
    return { name, spoken: name, threshold };
  }
  const { nextYear, daysLeft } = standing.seal;
  const year = sealYearText(t, nextYear);
  return {
    name: year.text,
    spoken: year.spoken,
    threshold: standing.totalCleanDays + daysLeft,
  };
}
