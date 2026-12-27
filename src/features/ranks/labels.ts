import type { TFunction } from 'i18next';

import type { Rank, RankCell, RankStanding } from '@/domain/ranks';
import { MS_PER_DAY } from '@/domain/time';
import { cleanDayCount, type WeekDay } from '@/domain/week';
import { nextTarget, rankLineText } from '@/features/home/labels';
import type { UnlockScreenData } from '@/features/ranks/unlock-params';
import { rankName, rankTitle } from '@/features/shared/rank-labels';

// Punctuation only, so the same in every language.
const HIDDEN_NAME = '???';

// "Cercle de l'Ombre".
export function circleName(t: TFunction, circle: Rank['circle']): string {
  return t(`ranks.circleNames.${circle}`);
}

export type CircleGroup = { readonly circle: Rank['circle']; readonly cells: readonly RankCell[] };

// The grid cells in one group per circle, in rank order.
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

function spokenCircle(t: TFunction, circle: Rank['circle']): string {
  return t('ranks.screen.circleSpoken', { number: circle, name: t(`ranks.circles.${circle}`) });
}

export type CurrentRankText = {
  readonly rank: Rank;
  readonly unlocked: boolean;
  readonly circle: string;
  readonly name: string;
  readonly sealed: boolean;
  readonly detail: string;
  // Under the progress bar: the total on the left, the next threshold on the right.
  readonly total: string;
  readonly target: string;
  readonly spokenLabel: string;
};

// Before day one the card says what the home rank line says: the first rank, locked, and the time
// left to it.
export function currentRankText(t: TFunction, standing: RankStanding): CurrentRankText {
  const rank = standing.status === 'pending' ? standing.first : standing.current;
  const circle = circleName(t, rank.circle);
  const spokenRankCircle = spokenCircle(t, rank.circle);
  if (standing.status === 'pending') {
    const line = rankLineText(t, standing);
    return {
      rank,
      unlocked: false,
      circle,
      name: line.name,
      sealed: false,
      detail: line.detail,
      total: t('ranks.screen.totalDays', { count: 0 }),
      target: t('ranks.screen.nextAt', { name: rankName(t, rank), count: rank.threshold }),
      spokenLabel: `${line.spokenLabel}, ${spokenRankCircle}`,
    };
  }
  const title = rankTitle(t, rank, standing.seal?.year ?? null);
  const target = nextTarget(t, standing);
  // Toward a rank the card says "Prochain rang dans 13 jours", toward a seal "An III dans 120 jours".
  const detailOf = (name: string) =>
    standing.next === null
      ? t('home.rank.nextIn', { name, count: target.daysLeft })
      : t('ranks.screen.nextIn', { count: target.daysLeft });
  return {
    rank,
    unlocked: true,
    circle,
    name: title.name,
    sealed: title.sealed,
    detail: detailOf(target.name),
    total: t('ranks.screen.totalDays', { count: standing.totalCleanDays }),
    target: t('ranks.screen.nextAt', { name: target.name, count: target.threshold }),
    spokenLabel: t('ranks.screen.spoken', {
      name: title.spoken,
      circle: spokenRankCircle,
      detail: detailOf(target.spoken),
    }),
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
  return {
    name,
    sealed: title.sealed,
    spokenLabel: t('ranks.screen.cellSpoken', {
      name: nameVisible ? title.spoken : t('ranks.screen.lockedName'),
      circle: t('ranks.screen.cellCircle', { number: rank.circle }),
      status: t(`ranks.screen.status.${state}`),
      days: t('units.day', { count: rank.threshold }),
    }),
  };
}

export type UnlockText = {
  readonly label: string;
  // The title of the screen, with the year of a seal marked for the italic accent.
  readonly name: string;
  readonly circle: string;
  readonly line: string;
  readonly others: string | null;
  readonly announcement: string;
};

// A new rank names its circle; a yearly seal, lighter, only says that one more year has passed.
export function unlockText(t: TFunction, data: UnlockScreenData): UnlockText {
  const days = t('ranks.unlocked.days', { count: data.totalCleanDays });
  if (data.kind === 'seal') {
    const title = rankTitle(t, data.rank, data.seal);
    return {
      label: t('ranks.seal.label'),
      name: title.accented,
      circle: circleName(t, data.rank.circle),
      line: t('ranks.seal.line', { days }),
      others: null,
      announcement: t('ranks.seal.spoken', { name: title.spoken }),
    };
  }
  const { highest, others } = data.unlock;
  const title = rankTitle(t, highest, data.seal);
  const circleLine =
    highest.tier === 1
      ? t(`ranks.unlocked.opens.${highest.circle}`)
      : t(`ranks.unlocked.advances.${highest.circle}`);
  return {
    label: t('ranks.unlocked.label'),
    name: title.accented,
    circle: circleName(t, highest.circle),
    line: t('ranks.unlocked.line', { days, circle: circleLine }),
    others:
      others.length === 0
        ? null
        : t('ranks.unlocked.others', {
            count: others.length,
            names: others.map((rank) => rankName(t, rank)).join(t('ranks.unlocked.listSeparator')),
          }),
    announcement: t('ranks.unlocked.spoken', {
      name: title.spoken,
      circle: spokenCircle(t, highest.circle),
    }),
  };
}

// "6 clean days in the last 7".
export function spokenWeek(t: TFunction, week: readonly WeekDay[]): string {
  return t('ranks.week.summary', { count: cleanDayCount(week) });
}

// Local day numbers count days from 1970-01-01, so formatting the day's start in UTC gives its
// weekday without the device time zone shifting it a second time.
export function weekdayInitial(language: string, day: number): string {
  return new Intl.DateTimeFormat(language, { weekday: 'narrow', timeZone: 'UTC' }).format(
    day * MS_PER_DAY,
  );
}
