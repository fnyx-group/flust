import type { TFunction } from 'i18next';

import type { PickerWords } from '@/data/screen-time-bridge';
import {
  countOf,
  EVERYTHING,
  type BlockedItems,
  type BlocksView,
  type UnblockRequest,
} from '@/domain/app-blocks';
import type { BlocksStatus, ChooseProblem } from '@/features/blocks/app-blocks';
import type { UnblockFailure } from '@/features/blocks/blocks-failures';

// How many of each, since flust knows nothing else of them: "2 apps, 1 category".
export function itemsText(t: TFunction, { apps, categories, sites }: BlockedItems): string {
  return [
    apps.length > 0 && t('blocks.count.apps', { count: apps.length }),
    categories.length > 0 && t('blocks.count.categories', { count: categories.length }),
    sites.length > 0 && t('blocks.count.sites', { count: sites.length }),
  ]
    .filter(Boolean)
    .join(', ');
}

// Nothing while the state is not known, as for the filter.
export function blocksValue(t: TFunction, { view, held }: BlocksStatus): string | undefined {
  switch (view.state) {
    case 'checking':
    case 'unknown':
      return undefined;
    case 'on':
      return t('blocks.value.on', { count: countOf(held) });
    case 'off':
    case 'inactive':
      return t(`blocks.value.${view.state}`);
    case 'voided':
    case 'unconfirmed':
    case 'unconfirmed-off':
      return t('blocks.value.unconfirmed');
  }
}

export function blocksStatusLine(t: TFunction, view: BlocksView): string {
  if (view.state === 'voided' && view.since) return t('blocks.status.voided-part');
  return t(`blocks.status.${view.state}`);
}

// Why, and what is left to know.
export function blocksDetail(t: TFunction, view: BlocksView): string | null {
  switch (view.state) {
    case 'inactive':
      return t(
        view.reason === 'screen-time' ? 'filter.inactive.screen-time.text' : 'blocks.removed',
      );
    case 'voided':
      return t(view.since ? 'blocks.voidedPart' : 'blocks.voided');
    case 'unconfirmed':
      return view.held ? t('blocks.held') : t('filter.screenTime.unconfirmed.missing');
    case 'off':
      return view.held === true ? t('blocks.mayReturn') : null;
    case 'checking':
    case 'on':
    case 'unconfirmed-off':
    case 'unknown':
      return null;
  }
}

export function pickerWords(t: TFunction): PickerWords {
  return {
    title: t('blocks.picker.title'),
    cancel: t('blocks.picker.cancel'),
    done: t('blocks.picker.done'),
  };
}

export function chooseProblemText(t: TFunction, problem: ChooseProblem): string {
  switch (problem) {
    case 'too-many':
    case 'too-many-swapped':
    case 'not-authorized':
    case 'unavailable':
      return t(`blocks.problem.${problem}`);
    case 'no-passcode':
    case 'no-account':
    case 'offline':
    case 'restricted':
    case 'conflict':
      return t(`filter.screenTime.problem.${problem}`);
  }
}

export function unblockFailureText(t: TFunction, failure: UnblockFailure): string {
  return t(`blocks.request.${failure}`);
}

export function aboutRequest(t: TFunction, { removal }: UnblockRequest): string {
  return removal === EVERYTHING
    ? t('blocks.request.aboutAll')
    : t('blocks.request.about', { items: itemsText(t, removal) });
}

export function unblockTitle(t: TFunction, { removal }: UnblockRequest): string {
  return removal === EVERYTHING
    ? t('blocks.request.confirmAllTitle')
    : t('blocks.request.confirmTitle', { items: itemsText(t, removal) });
}
