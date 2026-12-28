import type { TFunction } from 'i18next';

import {
  DAYS_PER_SEAL,
  FIRST_SEAL_YEAR,
  type Rank,
  type RankCell,
  type RankProgress,
  type RankStanding,
  type SealStanding,
} from '@/domain/ranks';
import { MS_PER_DAY } from '@/domain/time';
import { cleanDayCount, type WeekDay } from '@/domain/week';
import { firstRankText } from '@/features/home/labels';
import type { UnlockScreenData } from '@/features/ranks/unlock-params';
import { rankName, rankTitle, romanNumeral } from '@/features/shared/rank-labels';

// Punctuation only, so the same in every language.
const HIDDEN_NAME = '???';

export type CircleGroup = { readonly circle: Rank['circle']; readonly cells: readonly RankCell[] };

// The ranks in one group per circle, in rank order.
export function circleGroups(cells: readonly RankCell[]): CircleGroup[] {
  const groups: CircleGroup[] = [];
  for (const cell of cells) {
    const last = groups.at(-1);
    if (last?.circle === cell.rank.circle)
      groups[groups.length - 1] = { ...last, cells: [...last.cells, cell] };
    else groups.push({ circle: cell.rank.circle, cells: [cell] });
  }
  return groups;
}

export type CurrentRankText = {
  readonly rank: Rank;
  readonly unlocked: boolean;
  readonly name: string;
  readonly sealed: boolean;
  // Over the bar, its two ends: the days done on the left, what they go toward on the right. They are
  // the total and the next threshold, or from Ocean on, the days of the current year. Null for none.
  readonly total: string | null;
  readonly target: string;
  // Under the bar.
  readonly left: string;
  readonly spokenLabel: string;
};

// Before day one the tab says what the rank row of home says: the first rank, locked, and the time
// left to it, over the hours of the first day.
export function currentRankText(t: TFunction, standing: RankStanding): CurrentRankText {
  const rank = standing.status === 'pending' ? standing.first : standing.current;
  if (standing.status === 'pending') {
    const line = firstRankText(t, standing);
    return {
      rank,
      unlocked: false,
      name: line.name,
      sealed: false,
      total: t('home.firstDay'),
      target: t('units.hour', { count: 24 }),
      left: line.detail,
      spokenLabel: line.spokenLabel,
    };
  }
  const title = rankTitle(t, rank, standing.seal?.year ?? null);
  const progress =
    standing.next === null
      ? yearProgress(t, standing.seal, title.name)
      : rankProgressText(t, standing);
  return {
    rank,
    unlocked: true,
    name: title.name,
    sealed: title.sealed,
    total: progress.total,
    target: progress.target,
    left: progress.left,
    spokenLabel: [title.spoken, ...progress.spoken].join(', '),
  };
}

type ProgressText = Pick<CurrentRankText, 'total' | 'target' | 'left'> & {
  readonly spoken: readonly string[];
};

function rankProgressText(
  t: TFunction,
  { totalCleanDays: count, next }: Extract<RankStanding, { next: Rank }>,
): ProgressText {
  const target = next.threshold;
  const left = t('ranks.screen.left', { count: target - count, name: rankName(t, next) });
  return {
    total: count === 0 ? null : t('ranks.screen.totalDays', { count }),
    target: t('units.day', { count: target }),
    left,
    spoken: count === 0 ? [left] : [t('ranks.screen.progressSpoken', { count, target }), left],
  };
}

// The year of a seal starts at the seal, and the first one at Ocean, which has no seal yet.
function yearProgress(t: TFunction, seal: SealStanding, ocean: string): ProgressText {
  const count = seal.daysDone;
  const target = DAYS_PER_SEAL;
  const since = (year: (value: number) => string) =>
    seal.year < FIRST_SEAL_YEAR ? ocean : t('ranks.screen.sinceYear', { year: year(seal.year) });
  const leftOf = (year: (value: number) => string) =>
    t('ranks.screen.leftSeal', { count: seal.daysLeft, year: year(seal.nextYear) });
  const spokenYear = t('ranks.screen.yearSpoken', { count, target, since: since(String) });
  return {
    total: count === 0 ? null : t('ranks.screen.yearDays', { count, since: since(romanNumeral) }),
    target: t('units.day', { count: target }),
    left: leftOf(romanNumeral),
    spoken: count === 0 ? [leftOf(String)] : [spokenYear, leftOf(String)],
  };
}

// "6 sur 12".
export function unlockedCountText(t: TFunction, count: number, total: number): string {
  return t('ranks.collection.unlocked', { count, total });
}

// The last line of the collection: "Prochain rang, Écume à 60 jours cumulés.", or the next yearly
// seal once every rank is unlocked.
export function upcomingText(
  t: TFunction,
  { next }: Pick<RankProgress, 'next'>,
  seal: Pick<SealStanding, 'nextYear'> | null,
): { text: string; spoken: string } {
  if (next !== null) {
    const { rank } = next;
    const text = t('ranks.collection.nextRank', { name: rankName(t, rank), count: rank.threshold });
    return { text, spoken: text };
  }
  const year = seal?.nextYear ?? FIRST_SEAL_YEAR;
  const count = year * DAYS_PER_SEAL;
  return {
    text: t('ranks.collection.nextSeal', { year: romanNumeral(year), count }),
    spoken: t('ranks.collection.nextSeal', { year, count }),
  };
}

export type RankCellText = {
  readonly name: string;
  readonly sealed: boolean;
  readonly spokenLabel: string;
};

export function rankCellText(
  t: TFunction,
  { rank, state, nameVisible }: RankCell,
  seal: number | null = null,
): RankCellText {
  const name = nameVisible ? rankName(t, rank) : HIDDEN_NAME;
  const title = rankTitle(t, rank, seal);
  const days = t('units.day', { count: rank.threshold });
  return {
    name,
    sealed: title.sealed,
    // Without its name, all there is to say of a rank is that it is locked.
    spokenLabel: nameVisible
      ? t('ranks.screen.cellSpoken', {
          name: title.spoken,
          status: t(`ranks.screen.status.${state}`),
          days,
        })
      : t('ranks.screen.cellLocked', { days }),
  };
}

export type UnlockText = {
  readonly label: string;
  readonly name: string;
  readonly line: string;
  readonly others: string | null;
  readonly announcement: string;
};

export function unlockText(t: TFunction, data: UnlockScreenData): UnlockText {
  const days = t('ranks.unlocked.days', { count: data.totalCleanDays });
  if (data.kind === 'seal') {
    const title = rankTitle(t, data.rank, data.seal);
    return {
      label: t('ranks.seal.label'),
      name: title.name,
      line: days,
      others: null,
      announcement: t('ranks.seal.spoken', { name: title.spoken }),
    };
  }
  const { highest, others } = data.unlock;
  const title = rankTitle(t, highest, data.seal);
  return {
    label: t('ranks.unlocked.label'),
    name: title.name,
    line: days,
    others:
      others.length === 0
        ? null
        : t('ranks.unlocked.others', {
            count: others.length,
            names: others.map((rank) => rankName(t, rank)).join(t('ranks.unlocked.listSeparator')),
          }),
    announcement: t('ranks.unlocked.spoken', {
      name: title.spoken,
    }),
  };
}

// "6 clean days in the last 7", or what the strip is when it has none yet.
export function spokenWeek(t: TFunction, week: readonly WeekDay[]): string {
  const count = cleanDayCount(week);
  return count === 0 ? t('ranks.week.none') : t('ranks.week.summary', { count });
}

// Local day numbers count days from 1970-01-01, so formatting the day's start in UTC gives its
// weekday without the device time zone shifting it a second time.
export function weekdayInitial(language: string, day: number): string {
  return new Intl.DateTimeFormat(language, { weekday: 'narrow', timeZone: 'UTC' }).format(
    day * MS_PER_DAY,
  );
}
