import type { TFunction } from 'i18next';

import type { LapseSummary } from '@/domain/lapse';
import { rankTitle } from '@/features/shared/rank-labels';
import { isFirstMinute, shortHoursMinutes, spokenStreak } from '@/features/shared/streak-labels';

type TotalText = {
  readonly value: string;
  readonly caption: string;
  readonly spoken: string;
};

// A text, and how a screen reader says it.
type KeptText = { readonly text: string; readonly spoken: string };

// "47 clean days, kept", or nothing before the first one.
export function totalCard(t: TFunction, { totalCleanDays }: LapseSummary): TotalText | null {
  if (totalCleanDays === 0) return null;
  const value = String(totalCleanDays);
  const caption = t('lapse.total', { count: totalCleanDays });
  return { value, caption, spoken: `${value} ${caption}` };
}

// "12 days on this streak", or "3 h 20 on this streak" for a streak shorter than a day. Nothing in
// its first minute, nor for a first streak, whose days are the total already shown.
export function endedStreakLine(
  t: TFunction,
  { endedStreak, totalCleanDays }: LapseSummary,
): KeptText | null {
  if (isFirstMinute(endedStreak)) return null;
  if (endedStreak.unit === 'days') {
    if (endedStreak.days === totalCleanDays) return null;
    const text = `${endedStreak.days} ${t('lapse.streakDays', { count: endedStreak.days })}`;
    return { text, spoken: text };
  }
  return {
    text: t('lapse.streakShort', { time: shortHoursMinutes(t, endedStreak) }),
    spoken: t('lapse.streakShort', { time: spokenStreak(t, endedStreak) }),
  };
}

// "Ton rang reste Océan, an II.", with the year spoken as a number.
export function keptRank(t: TFunction, { rank, seal }: LapseSummary): KeptText | null {
  if (rank === null) return null;
  const title = rankTitle(t, rank, seal);
  return {
    text: t('lapse.rank', { name: title.name }),
    spoken: t('lapse.rank', { name: title.spoken }),
  };
}
