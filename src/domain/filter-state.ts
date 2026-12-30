// What the filter of each platform reports, and the one state the app shows from it
// (docs/product/content-filter.md, Known limits).

import type { FilterRequestKind } from '@/domain/filter-request';
import type { ScreenTimeInactiveReason, ScreenTimeView } from '@/domain/screen-time';

export const FILTER_STOP_REASONS = [
  'stopped',
  'revoked',
  'no-consent',
  'failed',
  'lists',
  'boot-deferred',
] as const;
export type FilterStopReason = (typeof FILTER_STOP_REASONS)[number];

// Why a running filter gets no answer from its resolvers: none answers on the network, or the phone
// has no network at all.
export const FILTER_SILENCES = ['no-answer', 'offline'] as const;
export type FilterSilence = (typeof FILTER_SILENCES)[number];

// The Android filter.
export type FilterStatus =
  | { readonly available: false }
  | {
      readonly available: true;
      // Android's VPN consent still holds.
      readonly consent: boolean;
      readonly running: boolean;
      // The person wants the filter on. This and Strict YouTube are null when the module cannot read
      // its settings and no running tunnel tells them.
      readonly enabled: boolean | null;
      readonly youtubeStrict: boolean | null;
      readonly stopReason: FilterStopReason | null;
      readonly strictPrivateDns: boolean;
      readonly otherVpn: boolean;
      // Null while a resolver answers, or before flust can tell.
      readonly silence: FilterSilence | null;
      // Whether Android's always-on VPN names flust, or null when only a running filter can tell.
      readonly alwaysOn: boolean | null;
      // Whether Android refuses every connection outside the VPN, or null when only a running
      // filter can tell. flust's VPN carries the names of sites alone, so nothing loads.
      readonly lockdown: boolean | null;
      // Whether Android pauses flust when it is not opened for months, which stops the filter, or
      // null where Android has no such pause.
      readonly pausedIfUnused: boolean | null;
    };

export type VpnFilterStatus = Extract<FilterStatus, { available: true }>;

// The iPhone filter, already judged: Screen Time answers later, and its first answers may be wrong.
export type ScreenTimeStatus = { readonly available: true; readonly screenTime: ScreenTimeView };

export type AppFilterStatus = FilterStatus | ScreenTimeStatus;

// What only the Android filter has, or null where there is another filter or none.
export function vpnStatus(status: AppFilterStatus): VpnFilterStatus | null {
  return status.available && !('screenTime' in status) ? status : null;
}

const SCREEN_TIME_REASONS = [
  'screen-time',
  'removed',
] as const satisfies readonly ScreenTimeInactiveReason[];

export const FILTER_INACTIVE_REASONS = [
  'private-dns',
  'other-vpn',
  'consent',
  'vpn-off',
  'lists',
  'boot-deferred',
  'stopped',
  'settings',
  ...SCREEN_TIME_REASONS,
] as const;
export type FilterInactiveReason = (typeof FILTER_INACTIVE_REASONS)[number];

export type FilterView =
  | { readonly state: 'unavailable' }
  | Extract<ScreenTimeView, { state: 'off' }>
  | { readonly state: 'on' }
  | { readonly state: 'inactive'; readonly reason: FilterInactiveReason }
  | { readonly state: FilterSilence }
  | { readonly state: 'lockdown' }
  | Extract<ScreenTimeView, { state: 'checking' | 'unknown' | 'unconfirmed' | 'unconfirmed-off' }>;

// The Android filter is inactive whenever it is wanted and does not protect: stopped, or running
// while strict Private DNS sends the lookups around it. One that runs without an answer from its
// resolvers still blocks, but then opens no site either: flust does not say that it protects. Nor
// of one whose VPN Android makes the only way out, which cuts the internet. The reasons follow what
// the person can do, most specific first. When the settings cannot be read, only the tunnel is
// known: without one, nothing protects, whether the filter is wanted or not.
export function filterView(status: AppFilterStatus): FilterView {
  if (!status.available) return { state: 'unavailable' };
  if ('screenTime' in status) return status.screenTime;
  if (status.enabled === false) return { state: 'off' };
  if (status.running) {
    if (status.lockdown === true) return { state: 'lockdown' };
    if (status.strictPrivateDns) return { state: 'inactive', reason: 'private-dns' };
    return { state: status.silence ?? 'on' };
  }
  if (status.enabled === null) return { state: 'inactive', reason: 'settings' };
  return { state: 'inactive', reason: stoppedReason(status) };
}

function stoppedReason(status: VpnFilterStatus): FilterInactiveReason {
  if (status.stopReason === 'lists') return 'lists';
  if (status.otherVpn) return 'other-vpn';
  if (!status.consent) return 'consent';
  if (status.stopReason === 'revoked') return 'vpn-off';
  if (status.stopReason === 'boot-deferred') return 'boot-deferred';
  return 'stopped';
}

// Whether the onboarding can say that the filter is on. On Android its tunnel may still be
// starting, so what the person asked for counts. Apple's store answers at once.
export function isTurnedOn(status: AppFilterStatus): boolean {
  const vpn = vpnStatus(status);
  return vpn === null ? filterView(status).state === 'on' : vpn.enabled === true;
}

// Whether a request has nothing left to wait for: what it is about is already off, or was turned off
// and flust cannot confirm it, which the state says and offers to check.
export function isRequestOver(kind: FilterRequestKind, status: AppFilterStatus): boolean {
  const { state } = filterView(status);
  if (state === 'off' || state === 'unconfirmed-off') return true;
  return kind === 'youtube' && vpnStatus(status)?.youtubeStrict === false;
}

// Whether the filter does its work, whatever keeps the sites from opening.
export function isFilterRunning({ state }: FilterView): boolean {
  return state === 'on' || state === 'no-answer' || state === 'offline' || state === 'lockdown';
}

// Whether the person asked for the filter and it is still so, whether it protects or not. Settings
// that cannot be read do not tell.
export function isFilterWanted(view: FilterView): boolean {
  if (view.state === 'inactive' && view.reason === 'settings') return false;
  return isFilterRunning(view) || filterWarning(view) !== null;
}

// What home says of a filter that is wanted, or may be: that it does not protect, that no resolver
// answers it, that Android cuts the internet with it, or that flust cannot tell. Nothing of a phone
// without a network, which says so itself.
const FILTER_WARNINGS = ['inactive', 'unconfirmed', 'no-answer', 'lockdown'] as const;
export type FilterWarning = (typeof FILTER_WARNINGS)[number];

export function filterWarning(view: FilterView): FilterWarning | null {
  return FILTER_WARNINGS.find((warning) => warning === view.state) ?? null;
}

// Whether what shows may soon be out of date by itself, and is worth reading again while it shows: on
// the iPhone, whose answers may only be late, and on Android while no resolver answers.
export function mayBeLate(status: AppFilterStatus): boolean {
  if (!status.available) return false;
  if (!('screenTime' in status)) return status.running && status.silence !== null;
  const { state } = status.screenTime;
  return (
    state === 'unknown' ||
    state === 'inactive' ||
    state === 'unconfirmed' ||
    state === 'unconfirmed-off'
  );
}

// What the always-on row shows next to its label: Android tells only a running filter whether
// always-on names it, so nothing shows otherwise.
export function alwaysOnValue(status: FilterStatus): 'on' | 'off' | null {
  if (!status.available || status.alwaysOn === null) return null;
  return status.alwaysOn ? 'on' : 'off';
}

// The line that says to tap the gear next to flust, until always-on is known to name it.
export function showsAlwaysOnGear(status: FilterStatus): boolean {
  return status.available && status.alwaysOn !== true;
}

// The row to keep Android from pausing flust, only while the filter is wanted and Android would
// pause it (docs/decisions/0049-filter-restart-after-crash.md).
export function showsUnusedAppsRow(status: FilterStatus): boolean {
  return status.available && status.enabled === true && status.pausedIfUnused === true;
}
