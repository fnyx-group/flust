import { DAYS_PER_SEAL, type RankStanding } from '@/domain/ranks';
import { MS_PER_DAY, MS_PER_HOUR } from '@/domain/time';

export type Graduation = { readonly marks: number; readonly filled: number };

const HOURS_PER_DAY = 24;

// More marks than that would run into each other on a small screen.
const MOST_MARKS = 60;

// One mark for each hour of the first day, then for each day up to the next rank, or for each year
// of Ocean, which has its own bar. Past 60 days a mark stands for several of them. A mark is filled
// once all of its time has passed, so the bar is never full before the rank is reached.
export function graduationOf(standing: RankStanding): Graduation {
  if (standing.status === 'pending') {
    return graduation(Math.floor((MS_PER_DAY - standing.msLeft) / MS_PER_HOUR), HOURS_PER_DAY);
  }
  if (standing.next === null) {
    return graduation(standing.seal.daysDone, DAYS_PER_SEAL);
  }
  return graduation(standing.totalCleanDays, standing.next.threshold);
}

function graduation(done: number, goal: number): Graduation {
  const marks = Math.min(MOST_MARKS, goal);
  return { marks, filled: Math.floor((done * marks) / goal) };
}
