import type { FilterRequestKind } from '@/domain/filter-request';
import type { FilterBridge } from '@/features/filter/filter-bridge';

export type EnableOutcome = 'started' | 'needs-disclosure' | 'refused' | 'failed';

// Turns the filter on, or brings it back after Android stopped it, on a tap: the only moment when
// flust takes the place of another VPN. Android's VPN dialog only shows after flust's own disclosure,
// which Google Play requires before consent: without `disclosed`, a missing consent asks for that
// disclosure first.
export async function enableFilter(
  bridge: FilterBridge,
  youtubeStrict: boolean | null,
  disclosed: boolean,
): Promise<EnableOutcome> {
  const status = bridge.status();
  if (!status.available) return 'failed';
  if (!status.consent || !(await bridge.takePlace())) {
    if (!disclosed) return 'needs-disclosure';
    if (!(await bridge.requestConsent())) return 'refused';
  }
  return (await bridge.start({ youtubeStrict })) ? 'started' : 'failed';
}

// Strengthening is immediate: YouTube strict applies at once, on a new tunnel that empties
// Android's DNS cache. Only a filter that is on takes it, so the switch has no effect while it is
// off.
export async function turnYoutubeStrictOn(bridge: FilterBridge): Promise<boolean> {
  const status = bridge.status();
  if (!status.available || status.enabled !== true) return false;
  return bridge.start({ youtubeStrict: true });
}

// Applies a request once it is confirmed, after its wait (docs/decisions/0040-filter-delay.md).
// False when nothing changed, so the screen never shows a weakening that did not happen.
export async function applyWeakening(
  bridge: FilterBridge,
  kind: FilterRequestKind,
): Promise<boolean> {
  if (kind === 'filter') return bridge.stop();
  const status = bridge.status();
  if (!status.available || status.enabled !== true) return false;
  return bridge.start({ youtubeStrict: false });
}
