import type { TFunction } from 'i18next';

import type { FilterRequestPhase } from '@/domain/filter-request';
import type { ScreenTimeProblem, ScreenTimeView } from '@/domain/screen-time';
import { requestLine } from '@/features/filter/labels';
import type { KeptAppsFailure } from '@/features/kept-apps/kept-apps';

// What the person can do about it, under the switch.
export type KeptAppsAction = 'turnOn' | 'finish' | 'check';

export type KeptAppsNotice = {
  readonly texts: readonly string[];
  readonly action: { readonly kind: KeptAppsAction; readonly label: string } | null;
};

// What the switch alone does not say, or null when it says it all.
export function keptAppsNotice(t: TFunction, view: ScreenTimeView): KeptAppsNotice | null {
  const status = t(`keptApps.status.${view.state}`);
  switch (view.state) {
    case 'on':
      return null;
    case 'off':
      if (view.stuck === true) {
        return {
          texts: [t('keptApps.request.kept')],
          action: { kind: 'check', label: t('filter.check') },
        };
      }
      return view.held === true
        ? {
            texts: [t('keptApps.left')],
            action: { kind: 'finish', label: t('blocks.action.giveAccess') },
          }
        : null;
    case 'checking':
      return { texts: [status], action: null };
    case 'unknown':
      return { texts: [status], action: { kind: 'check', label: t('filter.check') } };
    case 'inactive':
      return {
        texts: [
          status,
          t(
            view.reason === 'screen-time' ? 'filter.inactive.screen-time.text' : 'keptApps.removed',
          ),
        ],
        action: { kind: 'turnOn', label: t('keptApps.again') },
      };
    case 'unconfirmed':
      return {
        texts: [status, t('filter.screenTime.unconfirmed.missing')],
        action: { kind: 'turnOn', label: t('filter.screenTime.unconfirmed.action') },
      };
    case 'unconfirmed-off':
      return {
        texts: [status],
        action: { kind: 'finish', label: t('filter.screenTime.unconfirmed.action') },
      };
  }
}

export function enablingText(t: TFunction, problem: ScreenTimeProblem): string {
  return problem === 'not-authorized' || problem === 'unavailable'
    ? t(`keptApps.problem.${problem}`)
    : t(`filter.screenTime.problem.${problem}`);
}

// What the screen says when a request did not go through, as for the filter (shownFailure): that it
// stays on only while it reads as on, and nothing that the state already says.
export function shownTurningOff(
  failure: KeptAppsFailure,
  { state }: ScreenTimeView,
): KeptAppsFailure | null {
  if (failure === 'saveFailed') return failure;
  if (state === 'off' || state === 'unconfirmed-off') return null;
  return state === 'on' ? 'kept' : 'unconfirmed';
}

export function turningOffText(t: TFunction, failure: KeptAppsFailure): string {
  switch (failure) {
    case 'saveFailed':
      return t('filter.request.saveFailed');
    case 'kept':
      return t('keptApps.request.kept');
    case 'unconfirmed':
      return t('keptApps.status.unconfirmed-off');
  }
}

// Read aloud as the request starts, and when it can be confirmed: what it is about comes first, since
// the filter may have a request of its own on the same screen.
export function spokenKeptAppsRequest(t: TFunction, pending: FilterRequestPhase): string {
  return `${t('keptApps.request.about')} ${requestLine(t, pending) ?? ''}`;
}
