import type { Database, Executor } from '@/data/database';
import { readSetting, SETTING_KEYS, writeSetting } from '@/data/setting-store';
import { attempt, type StorageError } from '@/data/storage-error';
import { isRankId, type RankId } from '@/domain/ranks';
import { ok, type Result } from '@/domain/result';

export type RankStorageError = StorageError;

export type RankRepository = {
  loadUnlocked(): Promise<Result<RankId[], RankStorageError>>;
  unlock(ids: readonly RankId[]): Promise<Result<void, RankStorageError>>;
  // The highest yearly seal announced, 0 when none was or the value cannot be read.
  loadAnnouncedSeal(): Promise<Result<number, RankStorageError>>;
  // Keeps the highest year: a seal, like a rank, is never lost.
  announceSeal(year: number): Promise<Result<void, RankStorageError>>;
};

// There is no way to lock a rank again: an unlocked rank is never lost.
export function createRankRepository(db: Database): RankRepository {
  return {
    // Unknown ids are dropped rather than reported: rankProgress fills any gap they leave.
    loadUnlocked: () => attempt(async () => ok(await readUnlockedRanks(db))),

    unlock: (ids) =>
      attempt(async () => {
        await db.transaction((tx) => writeUnlockedRanks(tx, ids));
        return ok(undefined);
      }),

    loadAnnouncedSeal: () => attempt(async () => ok(await readAnnouncedSeal(db))),

    announceSeal: (year) =>
      attempt(async () => {
        await db.transaction((tx) => writeAnnouncedSeal(tx, year));
        return ok(undefined);
      }),
  };
}

export async function readUnlockedRanks(tx: Executor): Promise<RankId[]> {
  const rows = await tx.all('SELECT rank_id FROM unlocked_rank');
  return rows.map((row) => row.rank_id).filter(isRankId);
}

export async function writeUnlockedRanks(tx: Executor, ids: readonly RankId[]): Promise<void> {
  for (const id of ids) {
    await tx.run('INSERT OR IGNORE INTO unlocked_rank (rank_id) VALUES (?)', [id]);
  }
}

export async function readAnnouncedSeal(tx: Executor): Promise<number> {
  return parseYear(await readSetting(tx, SETTING_KEYS.announcedSeal));
}

export async function writeAnnouncedSeal(tx: Executor, year: number): Promise<void> {
  if (year <= (await readAnnouncedSeal(tx))) return;
  await writeSetting(tx, SETTING_KEYS.announcedSeal, String(year));
}

function parseYear(value: string | null): number {
  if (value === null || !/^\d{1,4}$/.test(value)) return 0;
  return Number(value);
}
