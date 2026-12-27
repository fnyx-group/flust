import type { TFunction } from 'i18next';

import type { LapseSummary } from '@/domain/lapse';
import { rankTitle } from '@/features/shared/rank-labels';
import { spokenStreak } from '@/features/shared/streak-labels';

type TotalText = {
  readonly value: string;
  readonly caption: string;
  readonly spoken: string;
};

// A text, and how a screen reader says it.
type KeptText = { readonly text: string; readonly spoken: string };

// "47 clean days, kept".
export function totalCard(t: TFunction, { totalCleanDays }: LapseSummary): TotalText {
  const value = String(totalCleanDays);
  const caption = t('lapse.total', { count: totalCleanDays });
  return { value, caption, spoken: `${value} ${caption}` };
}

// "12 days on this streak", or "3 h 20 on this streak" for a streak shorter than a day.
export function endedStreakLine(t: TFunction, { endedStreak }: LapseSummary): KeptText {
  if (endedStreak.unit === 'days') {
    const text = `${endedStreak.days} ${t('lapse.streakDays', { count: endedStreak.days })}`;
    return { text, spoken: text };
  }
  const caption = t('lapse.streakHours');
  const value = t('lapse.streakHoursValue', {
    hours: endedStreak.hours,
    minutes: String(endedStreak.minutes).padStart(2, '0'),
  });
  return {
    text: `${value} ${caption}`,
    spoken: `${spokenStreak(t, endedStreak)} ${caption}`,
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
