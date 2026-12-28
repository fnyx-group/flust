import { createVpnFilter } from '@/features/filter/app-filter';
import type { FilterBridge } from '@/features/filter/filter-bridge';

const ON = {
  available: true,
  consent: true,
  running: true,
  enabled: true,
  youtubeStrict: true,
  stopReason: null,
  strictPrivateDns: false,
  otherVpn: false,
  silence: null,
  alwaysOn: null,
  lockdown: null,
  pausedIfUnused: null,
} as const;

function vpn(works: boolean) {
  const bridge = {
    status: jest.fn(() => ON),
    takePlace: jest.fn(async () => true),
    requestConsent: jest.fn(async () => true),
    start: jest.fn(async () => works),
    stop: jest.fn(async () => works),
    resume: jest.fn(async () => true),
    describe: jest.fn(async () => undefined),
    measure: jest.fn(async () => null),
    openUnusedAppSettings: jest.fn(async () => true),
  } satisfies FilterBridge;
  return { bridge, filter: createVpnFilter(bridge) };
}

describe('the Android filter behind the shared screens', () => {
  it.each([
    [true, 'off'],
    [false, 'kept'],
  ] as const)('says what a confirmed request did when Android answers %s', async (works, said) => {
    const { bridge, filter } = vpn(works);
    expect(await filter.weaken('filter')).toBe(said);
    expect(bridge.stop).toHaveBeenCalledTimes(1);
    expect(await filter.weaken('youtube')).toBe(said);
    expect(bridge.start).toHaveBeenCalledWith({ youtubeStrict: false });
  });

  it('calls nothing for what only the iPhone needs', async () => {
    const { bridge, filter } = vpn(true);
    filter.start()();
    filter.check();
    filter.checkAgain();
    expect(await filter.finishTurningOff((task) => task())).toBeNull();
    expect(filter.withdraw()).toBe(true);
    expect(filter.progress()).toBe('idle');
    for (const call of Object.values(bridge)) expect(call).not.toHaveBeenCalled();
  });
});
