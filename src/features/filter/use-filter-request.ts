import type { FilterRepository } from '@/data/filter-repository';
import {
  requestWeakening,
  type FilterRequest,
  type FilterRequestKind,
  type FilterRequestPhase,
} from '@/domain/filter-request';
import { isRequestOver } from '@/domain/filter-state';
import type { AppFilter } from '@/features/filter/app-filter';
import { filterFailures } from '@/features/filter/filter-failures';
import { createStoredRequest } from '@/features/filter/stored-request';
import { useAppFilter } from '@/features/filter/use-app-filter';
import { useStoredRequest } from '@/features/filter/use-stored-request';
import { useStorage } from '@/features/storage/storage-context';

export type PendingRequest = { readonly kind: FilterRequestKind } & FilterRequestPhase;

// Why a request did not go through. What the screen says of it depends on the state (labels.ts).
// 'unconfirmed': flust cannot confirm that the filter is off. 'youtubeOn': Strict YouTube, which
// turns on with no request, could not be.
export type RequestFailure =
  'saveFailed' | 'unconfirmed' | 'failed.filter' | 'failed.youtube' | 'youtubeOn';

const known = new WeakMap<FilterRepository, ReturnType<typeof createFilterRequest>>();

// One for each database opened, as for the filter (filter-native.ts).
function filterRequest(repository: FilterRepository, filter: AppFilter) {
  const made = known.get(repository) ?? createFilterRequest(repository, filter);
  known.set(repository, made);
  return made;
}

function createFilterRequest(repository: FilterRepository, filter: AppFilter) {
  const stored = createStoredRequest<FilterRequest, RequestFailure>({
    repository,
    lastFailure: filterFailures(repository).request,
    isSame: (request, other) => request.kind === other.kind,
    async apply(confirmed, { kind }) {
      const outcome = (await confirmed()) === null ? 'kept' : await filter.weaken(kind);
      if (outcome === 'off') return null;
      return outcome === 'kept' ? `failed.${kind}` : 'unconfirmed';
    },
  });
  return {
    ...stored,
    // Reads the filter itself, at once: a screen under another one may still show it off when it was
    // turned on since. Not over a request being saved or applied, whose end is told to the screens.
    dropIfOver() {
      const { request, busy } = stored.shown();
      if (request === null || busy) return;
      if (isRequestOver(request.kind, filter.status())) stored.cancel();
    },
  };
}

// The request to weaken the filter, the same on every screen that shows it.
export function useFilterRequest(onApplied: () => void) {
  const requests = filterRequest(useStorage().filter, useAppFilter());
  const { request, phase, ...stored } = useStoredRequest(requests);
  const pending: PendingRequest | null =
    request === null || phase === null ? null : { kind: request.kind, ...phase };

  return {
    ...stored,
    pending,
    async ask(kind: FilterRequestKind) {
      await requests.ask(requestWeakening(kind));
    },
    cancel: requests.cancel,
    dropIfOver: requests.dropIfOver,
    async confirm() {
      await requests.confirm();
      onApplied();
    },
  };
}
