import { blocksRequestCodec, readBlockedItems } from '@/data/blocks-request-codec';
import type { Database } from '@/data/database';
import { parseJson } from '@/data/json-codec';
import {
  clearValue,
  createRequestRepository,
  createWantedRepository,
  saveValue,
  type RequestRepository,
  type WantedRepository,
} from '@/data/screen-time-settings';
import { readSetting, SETTING_KEYS } from '@/data/setting-store';
import { attempt, type StorageError } from '@/data/storage-error';
import { NOTHING, type BlockedItems, type UnblockRequest } from '@/domain/app-blocks';
import { ok, type Result } from '@/domain/result';

// Once the access was seen to be removed: Apple voids what was chosen before. Kept with what was
// chosen since, for as long as Apple's store holds anything else, also through a restore.
export type VoidedRepository = {
  // Null when the access was not seen to be removed since the choice was made.
  loadVoided(): Promise<Result<BlockedItems | null, StorageError>>;
  saveVoided(since: BlockedItems): Promise<Result<void, StorageError>>;
  clearVoided(): Promise<Result<void, StorageError>>;
};

// What flust keeps of the apps blocked on an iPhone (docs/decisions/0071-block-apps-on-iphone.md):
// whether something should be blocked, the request to unblock, with settings of their own, so that
// they never touch the filter's, and what is voided. What is blocked is in Apple's store alone.
export type BlocksRepository = RequestRepository<UnblockRequest> &
  WantedRepository &
  VoidedRepository;

export function createBlocksRepository(db: Database): BlocksRepository {
  const voided = SETTING_KEYS.blocksVoided;
  return {
    ...createRequestRepository(db, SETTING_KEYS.blocksRequest, blocksRequestCodec),
    ...createWantedRepository(db, SETTING_KEYS.blocksWanted),
    loadVoided: () =>
      attempt(async () => {
        const text = await readSetting(db, voided);
        // Damaged, it still says that the access was removed.
        return ok(text === null ? null : (readBlockedItems(parseJson(text)) ?? NOTHING));
      }),
    saveVoided: (since) => saveValue(db, voided, JSON.stringify(since)),
    clearVoided: () => clearValue(db, voided),
  };
}
