import * as fc from 'fast-check';

import {
  blocksView,
  covers,
  EVERYTHING,
  isNothing,
  isSameRemoval,
  isTooMany,
  requestBeforeAdding,
  MAX_OF_EACH,
  NOTHING,
  unblockRequest,
  union,
  wantedItems,
  without,
  type BlockedItems,
  type UnblockRequest,
} from '@/domain/app-blocks';
import {
  elapseRequest,
  FILTER_CONFIRM_MS,
  FILTER_WAIT_MS,
  FULL_REQUEST_MS,
  requestPhase,
} from '@/domain/filter-request';

const items = (apps: string[], categories: string[] = [], sites: string[] = []): BlockedItems => ({
  apps,
  categories,
  sites,
});

describe('a choice', () => {
  const held = items(['a', 'b'], ['social'], ['site']);

  it('asks for nothing when it only adds', () => {
    expect(unblockRequest(held, union(held, items(['c'])), null)).toBeNull();
    expect(unblockRequest(NOTHING, held, null)).toBeNull();
  });

  it('puts what it takes out behind a full wait, also when it adds at once', () => {
    expect(unblockRequest(held, items(['a', 'c'], ['social'], ['site']), null)).toEqual({
      removal: items(['b']),
      leftMs: FULL_REQUEST_MS,
    });
  });

  it('puts everything behind the wait when it is empty', () => {
    expect(unblockRequest(held, NOTHING, null)).toEqual({
      removal: EVERYTHING,
      leftMs: FULL_REQUEST_MS,
    });
  });

  it('takes a category exchanged for some of its apps as a removal', () => {
    expect(unblockRequest(items([], ['social']), items(['a']), null)?.removal).toEqual(
      items([], ['social']),
    );
  });

  it('does not take the same value of another kind for the same item', () => {
    expect(unblockRequest(items(['a']), items([], [], ['a']), null)?.removal).toEqual(items(['a']));
  });
});

describe('a choice while a request waits', () => {
  const held = items(['a', 'b', 'c']);
  const pending: UnblockRequest = { removal: items(['a', 'b']), leftMs: FILTER_CONFIRM_MS + 1 };

  it('opens on what the person still wants blocked', () => {
    expect(wantedItems(held, pending)).toEqual(items(['c']));
    expect(wantedItems(held, null)).toEqual(held);
  });

  it('keeps the request when nothing changes, and when it only adds', () => {
    expect(unblockRequest(held, items(['c']), pending)).toEqual(pending);
    expect(unblockRequest(held, items(['c', 'd']), pending)).toEqual(pending);
  });

  it('keeps the time of a request that loses an item', () => {
    expect(unblockRequest(held, items(['a', 'c']), pending)).toEqual({
      removal: items(['b']),
      leftMs: pending.leftMs,
    });
  });

  it('starts the wait again, for all of it, when the request gains an item', () => {
    expect(unblockRequest(held, NOTHING, pending)).toEqual({
      removal: EVERYTHING,
      leftMs: FULL_REQUEST_MS,
    });
    expect(unblockRequest(held, items(['a']), pending)?.leftMs).toBe(FULL_REQUEST_MS);
  });

  it('ends the request when all of it is wanted again', () => {
    expect(unblockRequest(held, held, pending)).toBeNull();
  });
});

describe('a choice while a request for everything waits', () => {
  const held = items(['a', 'b']);
  const pending: UnblockRequest = { removal: EVERYTHING, leftMs: 1 };

  it('opens on nothing', () => {
    expect(wantedItems(held, pending)).toEqual(NOTHING);
  });

  it('keeps the time when it only keeps some blocked', () => {
    expect(unblockRequest(held, items(['a']), pending)).toEqual({
      removal: items(['b']),
      leftMs: 1,
    });
    expect(unblockRequest(held, held, pending)).toBeNull();
  });

  it('starts the wait again when it adds', () => {
    expect(unblockRequest(held, items(['a', 'c']), pending)?.leftMs).toBe(FULL_REQUEST_MS);
  });

  it('starts again before what it would take out is added, and only then', () => {
    const again = { removal: EVERYTHING, leftMs: FULL_REQUEST_MS };
    expect(requestBeforeAdding(pending, items(['c']))).toEqual(again);
    expect(requestBeforeAdding(pending, NOTHING)).toBeNull();
    const list: UnblockRequest = { removal: items(['a']), leftMs: 1 };
    expect(requestBeforeAdding(list, items(['c']))).toBeNull();
    expect(requestBeforeAdding(list, items(['a', 'c']))).toEqual({
      ...list,
      leftMs: FULL_REQUEST_MS,
    });
  });

  it('is another request than one for the same items', () => {
    expect(isSameRemoval(EVERYTHING, EVERYTHING)).toBe(true);
    expect(isSameRemoval(EVERYTHING, held)).toBe(false);
    expect(isSameRemoval(items(['b', 'a']), held)).toBe(true);
    expect(isSameRemoval(items(['a']), held)).toBe(false);
  });
});

function goingOf(held: BlockedItems, pending: UnblockRequest | null): BlockedItems {
  if (pending === null) return NOTHING;
  return pending.removal === EVERYTHING ? held : pending.removal;
}

// Any series of choices, waits, confirmations and cancelled requests, against a plain account of
// when each item was last asked to go.
it('never unblocks an item before its own 20 minutes', async () => {
  const some = fc.subarray(['a', 'b', 'c', 'd']).map((apps) => items(apps));
  const step = fc.oneof(
    fc.record({ kind: fc.constant('choose' as const), chosen: some }),
    fc.record({ kind: fc.constant('wait' as const), ms: fc.nat(FULL_REQUEST_MS) }),
    fc.record({
      kind: fc.constantFrom('confirm' as const, 'cancel' as const, 'everything' as const),
    }),
  );
  await fc.assert(
    fc.property(fc.array(step, { maxLength: 40 }), (steps) => {
      let now = 0;
      let held = NOTHING;
      let pending: UnblockRequest | null = null;
      const askedAt = new Map<string, number>();
      for (const next of steps) {
        if (next.kind === 'choose' || (next.kind === 'everything' && pending === null)) {
          if (next.kind === 'choose') {
            pending = unblockRequest(held, next.chosen, pending);
            held = union(held, next.chosen);
          } else {
            pending = { removal: EVERYTHING, leftMs: FULL_REQUEST_MS };
          }
          const going: BlockedItems = goingOf(held, pending);
          for (const app of held.apps) {
            const goes = going.apps.includes(app);
            if (!goes) askedAt.delete(app);
            else if (!askedAt.has(app)) askedAt.set(app, now);
          }
        } else if (next.kind === 'wait') {
          now += next.ms;
          if (pending !== null) pending = elapseRequest(pending, next.ms);
          if (pending !== null && requestPhase(pending).phase === 'expired') pending = null;
        } else if (next.kind !== 'everything') {
          if (next.kind === 'confirm' && pending !== null) {
            if (requestPhase(pending).phase !== 'confirm') continue;
            const going = goingOf(held, pending);
            for (const app of going.apps) {
              expect(now - (askedAt.get(app) ?? now)).toBeGreaterThanOrEqual(FILTER_WAIT_MS);
            }
            held = without(held, going);
          }
          pending = null;
        }
        if (pending === null) askedAt.clear();
      }
    }),
  );
});

it('knows what has all of what, and what is empty', () => {
  expect(covers(items(['a', 'b']), items(['a']))).toBe(true);
  expect(covers(items(['a']), items(['a', 'b']))).toBe(false);
  expect(covers(NOTHING, NOTHING)).toBe(true);
  expect(isNothing(NOTHING)).toBe(true);
  expect(isNothing(items([], [], ['site']))).toBe(false);
});

it("counts Apple's limit for each kind", () => {
  const names = (count: number) => Array.from({ length: count }, (_, index) => String(index));
  expect(isTooMany(items(names(MAX_OF_EACH), names(MAX_OF_EACH), names(MAX_OF_EACH)))).toBe(false);
  expect(isTooMany(items([], [], names(MAX_OF_EACH + 1)))).toBe(true);
});

it('does not say that a choice made before the access was removed is on', () => {
  const held = items(['old', 'new']);
  const on = { state: 'on' } as const;
  expect(blocksView(on, null, held)).toEqual(on);
  expect(blocksView(on, NOTHING, held)).toEqual({ state: 'voided', since: false });
  // Until nothing is left from before.
  expect(blocksView(on, items(['new']), held)).toEqual({ state: 'voided', since: true });
  expect(blocksView(on, items(['new']), items(['new']))).toEqual(on);
  expect(blocksView({ state: 'off' }, NOTHING, held)).toEqual({ state: 'off' });
});
