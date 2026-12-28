import type { Journey } from '@/domain/journey';
import { currentStreakMs, streakStart, totalCleanDays } from '@/domain/streak';
import { MS_PER_DAY, wholeDays, type Timestamp } from '@/domain/time';

type RankDefinition = {
  readonly id: string;
  readonly circle: 1 | 2 | 3 | 4 | 5;
  readonly tier: 1 | 2 | 3;
  readonly threshold: number;
};

export const RANKS = [
  { id: 'novice', circle: 1, tier: 1, threshold: 1 },
  { id: 'apprentice', circle: 1, tier: 2, threshold: 3 },
  { id: 'initiate', circle: 1, tier: 3, threshold: 7 },
  { id: 'watcher', circle: 2, tier: 1, threshold: 14 },
  { id: 'black-mage', circle: 2, tier: 2, threshold: 30 },
  { id: 'sorcerer', circle: 2, tier: 3, threshold: 45 },
  { id: 'white-mage', circle: 3, tier: 1, threshold: 60 },
  { id: 'silver-mage', circle: 3, tier: 2, threshold: 90 },
  { id: 'archmage', circle: 3, tier: 3, threshold: 120 },
  { id: 'sovereign', circle: 4, tier: 1, threshold: 180 },
  { id: 'scarlet-mage', circle: 4, tier: 2, threshold: 270 },
  { id: 'free-soul', circle: 5, tier: 1, threshold: 365 },
] as const satisfies readonly RankDefinition[];

export type RankId = (typeof RANKS)[number]['id'];

export type Rank = RankDefinition & { readonly id: RankId };

export type RankUnlock = { readonly highest: Rank; readonly others: readonly Rank[] };

export type RankProgress = {
  readonly current: Rank | null;
  readonly unlocked: readonly RankId[];
  readonly unlock: RankUnlock | null;
  readonly next: { readonly rank: Rank; readonly daysLeft: number } | null;
};

// After Ocean, every 365 more total clean days add a yearly seal: Ocean is year 1, and the
// first seal is year 2, at 730 days (docs/decisions/0061-yearly-seals.md).
export const DAYS_PER_SEAL = 365;
export const FIRST_SEAL_YEAR = 2;

export type SealStanding = {
  // 1 before the first seal.
  readonly year: number;
  readonly nextYear: number;
  readonly daysLeft: number;
  // The clean days since the year began: 0 when a backdated lapse takes the total under the start of
  // a year already announced.
  readonly daysDone: number;
};

// What a lapse would take away: the ranks reached and not stored yet, and the seal, or null.
export type KeptRanks = { readonly ranks: readonly RankId[]; readonly seal: number | null };

// Before the first rank, progress is measured in time toward the first clean day. Afterwards it
// is total clean days over the next threshold, and, from Ocean on, the days of the current
// year toward the next seal.
export type RankStanding =
  | {
      readonly status: 'pending';
      readonly first: Rank;
      readonly msLeft: number;
    }
  | (RankedStanding &
      // Toward the next rank, or, once every rank is unlocked, toward the next yearly seal.
      (
        | { readonly next: Rank; readonly seal: null }
        | { readonly next: null; readonly seal: SealStanding }
      ));

type RankedStanding = {
  readonly status: 'ranked';
  readonly current: Rank;
  readonly totalCleanDays: number;
};

const ALL_RANKS: readonly Rank[] = RANKS;
const FIRST_RANK: Rank = RANKS[0];

export function isRankId(value: unknown): value is RankId {
  return ALL_RANKS.some((rank) => rank.id === value);
}

// Unlocked ranks are passed in rather than recomputed, because a backdated lapse can lower
// the total and a rank must never be lost. Ranks unlock in order, so every rank up to the
// highest previously unlocked one counts as unlocked, which also fills gaps in corrupted data.
export function rankProgress(
  previouslyUnlocked: readonly RankId[],
  totalCleanDays: number,
): RankProgress {
  const previousCount = highestIndex(previouslyUnlocked) + 1;
  const unlockedRanks = ALL_RANKS.filter(
    (rank, index) => index < previousCount || rank.threshold <= totalCleanDays,
  );
  const current = unlockedRanks.at(-1) ?? null;
  const nextRank = ALL_RANKS[unlockedRanks.length];
  return {
    current,
    unlocked: unlockedRanks.map((rank) => rank.id),
    unlock: toUnlock(unlockedRanks.slice(previousCount)),
    next: nextRank ? { rank: nextRank, daysLeft: nextRank.threshold - totalCleanDays } : null,
  };
}

// A rank shows as soon as the total reaches it, but is stored only when its screen opens, which waits
// for hours after a lapse. A lapse logged meanwhile can lower the total by a day, and take away a
// rank already seen: storing it with the lapse keeps it, and the ones under it with it, since ranks
// unlock in order. When the lapse takes none away, nothing is stored, and their screen opens later.
// `before` and `after` are total clean days.
export function ranksToKeep(
  before: number,
  after: number,
  stored: readonly RankId[],
  announcedSeal: number,
): KeptRanks {
  const had = rankProgress(stored, before);
  const left = rankProgress(stored, after);
  const lost = had.unlocked.length > left.unlocked.length;
  const seal = hasEveryRank(had) ? sealToAnnounce(before, announcedSeal) : null;
  return {
    ranks: lost ? had.unlocked.filter((id) => !stored.includes(id)) : [],
    seal: seal !== null && seal.year > sealYear(after) ? seal.year : null,
  };
}

function highestIndex(ids: readonly RankId[]): number {
  return Math.max(-1, ...ids.map((id) => ALL_RANKS.findIndex((rank) => rank.id === id)));
}

function toUnlock(newlyUnlocked: readonly Rank[]): RankUnlock | null {
  const highest = newlyUnlocked.at(-1);
  return highest ? { highest, others: newlyUnlocked.slice(0, -1) } : null;
}

// Without a rank, total clean days are 0, so every segment is shorter than a day and the first
// day completes when the current streak reaches 24 hours. The streak is clamped to that day, so a
// clock set before the streak start never shows more than 24 hours left.
// A seal announced once is kept, like a rank, even when a backdated lapse lowers the total.
export function rankStanding(
  journey: Journey,
  unlockedRanks: readonly RankId[],
  now: Timestamp,
  announcedSeal = 0,
): RankStanding {
  const total = totalCleanDays(journey, now);
  const progress = rankProgress(unlockedRanks, total);
  if (progress.current === null) {
    const elapsed = Math.min(MS_PER_DAY, Math.max(0, currentStreakMs(journey, now)));
    return {
      status: 'pending',
      first: FIRST_RANK,
      msLeft: MS_PER_DAY - elapsed,
    };
  }
  const ranked = { status: 'ranked', current: progress.current, totalCleanDays: total } as const;
  const next = progress.next?.rank;
  if (next === undefined) {
    return { ...ranked, next: null, seal: sealStanding(total, announcedSeal) };
  }
  // The next rank is above every unlocked one, so its threshold is above the total.
  return { ...ranked, next, seal: null };
}

// Standings are rebuilt on each clock tick: comparing their fields, the seal's included, lets a
// screen re-render only when what it shows changes.
export function sameStanding(a: RankStanding, b: RankStanding): boolean {
  const sealA = 'seal' in a ? a.seal : null;
  const sealB = 'seal' in b ? b.seal : null;
  const sameSeal = sealA === null || sealB === null ? sealA === sealB : sameFlat(sealA, sealB);
  return sameSeal && sameFlat({ ...a, seal: null }, { ...b, seal: null });
}

function sameFlat(a: object, b: object): boolean {
  const entries = Object.entries(a);
  return (
    entries.length === Object.keys(b).length &&
    entries.every(([key, value]) => Object.is(value, (b as Record<string, unknown>)[key]))
  );
}

// The year of Ocean that a total reaches: 1 from 365 days, 2 from 730, and so on.
export function sealYear(totalCleanDays: number): number {
  return Math.floor(totalCleanDays / DAYS_PER_SEAL);
}

export function sealStanding(totalCleanDays: number, announcedSeal = 0): SealStanding {
  const year = Math.max(1, sealYear(totalCleanDays), announcedSeal);
  const nextYear = year + 1;
  return {
    year,
    nextYear,
    daysLeft: nextYear * DAYS_PER_SEAL - totalCleanDays,
    daysDone: Math.max(0, totalCleanDays - year * DAYS_PER_SEAL),
  };
}

function hasEveryRank(progress: RankProgress): boolean {
  return progress.current !== null && progress.next === null;
}

export type RankCellState = 'unlocked' | 'current' | 'next' | 'locked';

export type RankCell = {
  readonly rank: Rank;
  readonly state: RankCellState;
  readonly nameVisible: boolean;
};

// Locked ranks hide their name, except the next one, which shows what the user is working toward.
export function rankGrid(progress: RankProgress): RankCell[] {
  const unlockedCount = progress.unlocked.length;
  return ALL_RANKS.map((rank, index) => {
    const state = cellState(index, unlockedCount);
    return { rank, state, nameVisible: state !== 'locked' };
  });
}

function cellState(index: number, unlockedCount: number): RankCellState {
  if (index < unlockedCount - 1) return 'unlocked';
  if (index === unlockedCount - 1) return 'current';
  if (index === unlockedCount) return 'next';
  return 'locked';
}

export type PendingUnlock = { readonly unlock: RankUnlock; readonly totalCleanDays: number };

export function pendingUnlock(
  journey: Journey,
  storedRanks: readonly RankId[],
  now: Timestamp,
): PendingUnlock | null {
  const total = totalCleanDays(journey, now);
  const { unlock } = rankProgress(storedRanks, total);
  return unlock ? { unlock, totalCleanDays: total } : null;
}

// The year of a seal reached and not announced yet, once Ocean is unlocked. An Ocean
// unlocked at the same time is announced by the rank's screen, which records the seal with it.
export type PendingSeal = { readonly year: number; readonly totalCleanDays: number };

export function pendingSeal(
  journey: Journey,
  unlockedRanks: readonly RankId[],
  announcedSeal: number,
  now: Timestamp,
): PendingSeal | null {
  const total = totalCleanDays(journey, now);
  if (!hasEveryRank(rankProgress(unlockedRanks, total))) return null;
  return sealToAnnounce(total, announcedSeal);
}

// The seal a total reaches beyond the one announced, or null.
export function sealToAnnounce(totalCleanDays: number, announcedSeal: number): PendingSeal | null {
  const year = sealYear(totalCleanDays);
  return year >= FIRST_SEAL_YEAR && year > announcedSeal ? { year, totalCleanDays } : null;
}

// The instant the next rank is reached if the current streak goes on, or null once every rank is
// unlocked. Days of earlier streaks are already counted, so the rest comes from the current one.
export function nextRankAt(
  journey: Journey,
  unlockedRanks: readonly RankId[],
  now: Timestamp,
): Timestamp | null {
  const total = totalCleanDays(journey, now);
  const next = rankProgress(unlockedRanks, total).next;
  if (next === null) return null;
  return reachedAt(journey, total, next.rank.threshold, now);
}

// The instant the next yearly seal is reached, once every rank is unlocked, or null before.
export function nextSealAt(
  journey: Journey,
  unlockedRanks: readonly RankId[],
  announcedSeal: number,
  now: Timestamp,
): Timestamp | null {
  const total = totalCleanDays(journey, now);
  if (!hasEveryRank(rankProgress(unlockedRanks, total))) return null;
  const { nextYear } = sealStanding(total, announcedSeal);
  return reachedAt(journey, total, nextYear * DAYS_PER_SEAL, now);
}

function reachedAt(journey: Journey, total: number, days: number, now: Timestamp): Timestamp {
  const earlierDays = total - wholeDays(currentStreakMs(journey, now));
  return streakStart(journey) + (days - earlierDays) * MS_PER_DAY;
}

// Rebuilds an unlock from ids that crossed a boundary as text, such as route parameters, so
// anything unknown is refused rather than shown.
export function unlockFromIds(ids: readonly string[]): RankUnlock | null {
  if (!ids.every(isRankId)) return null;
  return toUnlock(ALL_RANKS.filter((rank) => ids.includes(rank.id)));
}

export function withUnlocked(stored: readonly RankId[], added: readonly RankId[]): RankId[] {
  return ALL_RANKS.filter((rank) => stored.includes(rank.id) || added.includes(rank.id)).map(
    (rank) => rank.id,
  );
}
