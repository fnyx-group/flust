import { isRecord } from '@/data/json-codec';
import { createRequestCodec } from '@/data/saved-request-codec';
import { EVERYTHING, type BlockedItems, type Removal } from '@/domain/app-blocks';

// What the request would unblock, for as long as it waits, with Apple's values unless it is
// everything (docs/decisions/0071-block-apps-on-iphone.md).
export const blocksRequestCodec = createRequestCodec<{ readonly removal: Removal }>(
  ({ removal }) => ({ removal }),
  ({ removal }) => {
    if (removal === EVERYTHING) return { removal };
    const items = readBlockedItems(removal);
    return items === null ? null : { removal: items };
  },
);

export function readBlockedItems(value: unknown): BlockedItems | null {
  if (!isRecord(value)) return null;
  const { apps, categories, sites } = value;
  if (!isTexts(apps) || !isTexts(categories) || !isTexts(sites)) return null;
  return { apps, categories, sites };
}

function isTexts(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
