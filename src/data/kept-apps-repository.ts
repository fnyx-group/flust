import type { Database } from '@/data/database';
import { createRequestCodec } from '@/data/saved-request-codec';
import {
  createRequestRepository,
  createWantedRepository,
  type RequestRepository,
  type WantedRepository,
} from '@/data/screen-time-settings';
import { SETTING_KEYS } from '@/data/setting-store';
import type { Waiting } from '@/domain/filter-request';

// There is one thing to ask for, so the request holds its time and nothing else.
const keptAppsRequestCodec = createRequestCodec<object>(
  () => ({}),
  () => ({}),
);

// Whether an iPhone should keep its apps from being deleted, and the request to stop
// (docs/decisions/0077-keep-apps-on-iphone.md), with settings of their own, so that they never touch
// those of the filter or of the blocked apps.
export type KeptAppsRepository = RequestRepository<Waiting> & WantedRepository;

export function createKeptAppsRepository(db: Database): KeptAppsRepository {
  return {
    ...createRequestRepository(db, SETTING_KEYS.keptAppsRequest, keptAppsRequestCodec),
    ...createWantedRepository(db, SETTING_KEYS.keptAppsWanted),
  };
}
