import type { Database } from '@/data/database';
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
    loadUnlocked: () =>
      attempt(async () => {
        const rows = await db.all('SELECT rank_id FROM unlocked_rank');
        return ok(rows.map((row) => row.rank_id).filter(isRankId));
      }),

    unlock: (ids) =>
      attempt(async () => {
        await db.transaction(async (tx) => {
          for (const id of ids) {
            await tx.run('INSERT OR IGNORE INTO unlocked_rank (rank_id) VALUES (?)', [id]);
          }
        });
        return ok(undefined);
      }),

    loadAnnouncedSeal: () =>
      attempt(async () => ok(parseYear(await readSetting(db, SETTING_KEYS.announcedSeal)))),

    announceSeal: (year) =>
      attempt(async () => {
        await db.transaction(async (tx) => {
          const stored = parseYear(await readSetting(tx, SETTING_KEYS.announcedSeal));
          if (year > stored) await writeSetting(tx, SETTING_KEYS.announcedSeal, String(year));
        });
        return ok(undefined);
      }),
  };
}

function parseYear(value: string | null): number {
  if (value === null || !/^\d{1,4}$/.test(value)) return 0;
  return Number(value);
}
