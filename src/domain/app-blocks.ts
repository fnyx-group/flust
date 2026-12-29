// What the person blocks on an iPhone besides the filter: apps, whole categories and sites
// (docs/decisions/0071-block-apps-on-iphone.md).

import { FULL_REQUEST_MS, type Waiting } from '@/domain/filter-request';
import type { ScreenTimeView } from '@/domain/screen-time';

// Apple's opaque values, written as text by modules/flust-filter. flust compares and counts them,
// and never knows what they stand for.
export type BlockedItems = {
  readonly apps: readonly string[];
  readonly categories: readonly string[];
  readonly sites: readonly string[];
};

export const NOTHING: BlockedItems = { apps: [], categories: [], sites: [] };

// Apple documents this many apps, categories and sites at once. The Swift module refuses more too.
export const MAX_OF_EACH = 50;

function each(change: (kind: keyof BlockedItems) => readonly string[]): BlockedItems {
  return { apps: change('apps'), categories: change('categories'), sites: change('sites') };
}

export function union(some: BlockedItems, more: BlockedItems): BlockedItems {
  return each((kind) => [...new Set([...some[kind], ...more[kind]])]);
}

export function without(items: BlockedItems, gone: BlockedItems): BlockedItems {
  return each((kind) => items[kind].filter((item) => !gone[kind].includes(item)));
}

export function countOf({ apps, categories, sites }: BlockedItems): number {
  return apps.length + categories.length + sites.length;
}

export const isNothing = (items: BlockedItems) => countOf(items) === 0;

// Whether `items` has all of `part`.
export const covers = (items: BlockedItems, part: BlockedItems) => isNothing(without(part, items));

export function common(some: BlockedItems, others: BlockedItems): BlockedItems {
  return each((kind) => some[kind].filter((item) => others[kind].includes(item)));
}

export const areSame = (some: BlockedItems, others: BlockedItems) =>
  covers(some, others) && covers(others, some);

export function isTooMany({ apps, categories, sites }: BlockedItems): boolean {
  return [apps, categories, sites].some((items) => items.length > MAX_OF_EACH);
}

// Not a list of what is blocked, so that it still works should Apple change its values meanwhile.
export const EVERYTHING = 'everything';
export type Removal = BlockedItems | typeof EVERYTHING;

// A request to unblock exactly this. Nothing else is unblocked when it is confirmed.
export type UnblockRequest = { readonly removal: Removal } & Waiting;

export function isSameRemoval(some: Removal, other: Removal): boolean {
  if (some === EVERYTHING || other === EVERYTHING) return some === other;
  return areSame(some, other);
}

// What the picker opens on: what the person wants blocked, so without what they already asked to
// unblock.
export function wantedItems(held: BlockedItems, pending: UnblockRequest | null): BlockedItems {
  if (pending === null) return held;
  return pending.removal === EVERYTHING ? NOTHING : without(held, pending.removal);
}

// The request that follows a choice, or null when nothing blocked was taken out of it. What is new in
// the choice needs none: it is blocked at once.
//
// The one rule of the wait: a request that gains an item starts its wait again, for all of it. One
// that only loses items keeps its time, since each item left has waited as long. So nothing is ever
// unblocked before its own 20 minutes, however the choice changes meanwhile.
//
// A request for everything would take what is added along with the rest: requestBeforeAdding.
export function unblockRequest(
  held: BlockedItems,
  chosen: BlockedItems,
  pending: UnblockRequest | null,
): UnblockRequest | null {
  const left = without(held, chosen);
  if (isNothing(left)) return null;
  return {
    removal: isNothing(chosen) ? EVERYTHING : left,
    leftMs: pending !== null && waited(pending.removal) ? pending.leftMs : FULL_REQUEST_MS,
  };

  function waited(removal: Removal): boolean {
    return removal === EVERYTHING ? covers(held, chosen) : covers(removal, left);
  }
}

// The request to save before `added` is blocked, or null when it stays as it is. One that would take
// any of it out starts its wait again, so that it never does with the time of before.
export function requestBeforeAdding(
  pending: UnblockRequest,
  added: BlockedItems,
): UnblockRequest | null {
  const { removal } = pending;
  const taken = removal === EVERYTHING ? added : common(added, removal);
  return isNothing(taken) ? null : { removal, leftMs: FULL_REQUEST_MS };
}

// 'voided': the access was removed since the choice was made. Apple then voids the values that the
// choice is made of, so what the store holds may block nothing any more.
// `since`: a part of it was chosen after that, and blocks.
export type BlocksView = ScreenTimeView | { readonly state: 'voided'; readonly since: boolean };

// `since` is what was chosen after the access was seen to be removed, or null when it was not. The
// view stays 'voided' for as long as the store holds anything else.
export function blocksView(
  view: ScreenTimeView,
  since: BlockedItems | null,
  held: BlockedItems,
): BlocksView {
  if (view.state !== 'on' || since === null || covers(since, held)) return view;
  return { state: 'voided', since: !isNothing(common(held, since)) };
}
