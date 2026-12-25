import type { TFunction } from 'i18next';

import {
  filterView,
  vpnStatus,
  type AppFilterStatus,
  type FilterInactiveReason,
  type FilterView,
} from '@/domain/filter-state';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/domain/time';
import type { EnableProblem } from '@/features/filter/app-filter';
import type { FilterNotificationWords } from '@/features/filter/filter-bridge';
import { filterOffer } from '@/features/filter/filter-offer';
import type { PendingRequest, RequestFailure } from '@/features/filter/use-filter-request';

type ShownView = Exclude<FilterView, { state: 'unavailable' }>;

// Neutral on purpose, like the reminders: nothing in the notification says what flust is for.
export function filterNotificationWords(t: TFunction): FilterNotificationWords {
  return {
    channelName: t('filter.notification.channelName'),
    text: t('filter.notification.text'),
  };
}

// Nothing while the state is not known: a value that may be wrong is worse than none.
export function filterValue(t: TFunction, view: ShownView): string | undefined {
  if (view.state === 'checking' || view.state === 'unknown') return undefined;
  if (view.state === 'unconfirmed-off') return t('filter.value.unconfirmed');
  return t(`filter.value.${view.state}`);
}

export function filterStatusLine(t: TFunction, view: ShownView): string {
  return t(view.state === 'on' ? filterOffer().on : `filter.status.${view.state}`);
}

// Why the filter did not turn on, and what the person can do.
export function enableProblemText(t: TFunction, problem: EnableProblem): string {
  return problem === 'refused' || problem === 'failed'
    ? t(`filter.${problem}`)
    : t(`filter.screenTime.problem.${problem}`);
}

// What to do next: nothing for lists that cannot be read, which only an update or a new install
// brings back.
export type ReasonAction = 'enable' | 'network-settings' | null;

export function reasonAction(reason: FilterInactiveReason): ReasonAction {
  if (reason === 'lists') return null;
  return reason === 'private-dns' ? 'network-settings' : 'enable';
}

export function reasonText(t: TFunction, reason: FilterInactiveReason): string {
  return t(`filter.inactive.${reason}.text`);
}

export function reasonActionLabel(
  t: TFunction,
  reason: Exclude<FilterInactiveReason, 'lists'>,
): string {
  return t(`filter.inactive.${reason}.action`);
}

// Seconds under a minute, then whole minutes rounded up, like the lock wait.
export function remainingLabel(t: TFunction, ms: number): string {
  return ms < MS_PER_MINUTE
    ? t('filter.request.seconds', { count: Math.ceil(ms / MS_PER_SECOND) })
    : t('filter.request.minutes', { count: Math.ceil(ms / MS_PER_MINUTE) });
}

export function requestLine(t: TFunction, pending: PendingRequest): string | null {
  if (pending.phase === 'waiting') {
    return t(`filter.request.${pending.kind}`, { time: remainingLabel(t, pending.waitMs) });
  }
  if (pending.phase === 'confirm') {
    return t('filter.request.ready', { time: remainingLabel(t, pending.confirmMs) });
  }
  return null;
}

// 'notOff': the same failure as 'failed', with nothing said of what stays on.
export type ShownFailure = RequestFailure | 'notOff.filter' | 'notOff.youtube';

// What the screen says when a request did not go through. The filter, or Strict YouTube, is said to
// be still on only while it reads as on, which it may do, or no longer do, after the request ended.
// Otherwise Android says only that it could not be turned off, and the iPhone that it cannot confirm
// that it is off. Nothing to add to a state that says that it is off, or that flust cannot confirm
// it.
export function shownFailure(
  failure: RequestFailure,
  status: AppFilterStatus,
): ShownFailure | null {
  if (failure === 'saveFailed') return failure;
  const { state } = filterView(status);
  if (state === 'off' || state === 'unconfirmed-off') return null;
  const vpn = vpnStatus(status);
  if (vpn === null) return state === 'on' ? 'failed.filter' : 'unconfirmed';
  if (failure === 'youtubeOn') return vpn.youtubeStrict === true ? null : failure;
  if (failure === 'failed.youtube') {
    if (vpn.youtubeStrict === false) return null;
    return state === 'on' ? failure : 'notOff.youtube';
  }
  return state === 'on' ? failure : 'notOff.filter';
}

export function requestFailureText(t: TFunction, failure: ShownFailure): string {
  if (failure === 'unconfirmed') return t('filter.status.unconfirmed-off');
  if (failure === 'youtubeOn') return t('filter.youtubeStrictFailed');
  return t(`filter.request.${failure}`);
}

export function confirmTitle(t: TFunction, pending: PendingRequest): string {
  return pending.kind === 'filter'
    ? t('filter.request.confirmFilterTitle')
    : t('filter.request.confirmYoutubeTitle');
}
