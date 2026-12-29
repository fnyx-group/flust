import type { Database } from '@/data/database';
import { filterRequestCodec } from '@/data/filter-request-codec';
import {
  createRequestRepository,
  createWantedRepository,
  type RequestRepository,
  type WantedRepository,
} from '@/data/screen-time-settings';
import { SETTING_KEYS } from '@/data/setting-store';
import type { FilterRequest } from '@/domain/filter-request';

// The pending request to weaken the filter (docs/decisions/0040-filter-delay.md), and, on iOS,
// whether the filter should be on (docs/decisions/0057-ios-content-filter.md). On Android the
// filter's own settings live outside the database, in the module, so it can start at boot.
export type FilterRepository = RequestRepository<FilterRequest> & WantedRepository;

export function createFilterRepository(db: Database): FilterRepository {
  return {
    ...createRequestRepository(db, SETTING_KEYS.filterRequest, filterRequestCodec),
    ...createWantedRepository(db, SETTING_KEYS.filterWanted),
  };
}
