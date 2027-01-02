import type { AppFilter } from '@/features/filter/app-filter';
import { createScreenTimeSwitch } from '@/features/filter/screen-time-switch';

// The iPhone filter (docs/decisions/0057-ios-content-filter.md).
export function createScreenTimeFilter(
  deps: Parameters<typeof createScreenTimeSwitch>[0],
): AppFilter {
  const { view, turnOn, turnOff, ...shared } = createScreenTimeSwitch(deps);
  return {
    ...shared,
    status: () => ({ available: true, screenTime: view() }),
    enable: async ({ disclosed, systemScreen }) =>
      disclosed ? turnOn(systemScreen) : 'needs-disclosure',
    weaken: async (kind) => (kind === 'filter' ? turnOff() : 'kept'),
  };
}
