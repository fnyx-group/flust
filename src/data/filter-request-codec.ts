import { createRequestCodec } from '@/data/saved-request-codec';
import { isFilterRequestKind, type FilterRequestKind } from '@/domain/filter-request';

export const filterRequestCodec = createRequestCodec<{ readonly kind: FilterRequestKind }>(
  ({ kind }) => ({ kind }),
  ({ kind }) => (isFilterRequestKind(kind) ? { kind } : null),
);
