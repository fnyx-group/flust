import type { ScreenTimeView } from '@/domain/screen-time';
import {
  alwaysOnValue,
  filterView,
  filterWarning,
  isFilterRunning,
  isFilterWanted,
  isTurnedOn,
  mayBeLate,
  showsAlwaysOnGear,
  showsUnusedAppsRow,
  vpnStatus,
  type FilterStatus,
} from '@/domain/filter-state';

const RUNNING: FilterStatus = {
  available: true,
  consent: true,
  running: true,
  enabled: true,
  youtubeStrict: false,
  stopReason: null,
  strictPrivateDns: false,
  otherVpn: false,
  silence: null,
  alwaysOn: null,
  lockdown: null,
  pausedIfUnused: null,
};

const STOPPED: FilterStatus = { ...RUNNING, running: false };

describe('the filter state', () => {
  it('is unavailable where there is no filter', () => {
    expect(filterView({ available: false })).toEqual({ state: 'unavailable' });
  });

  it('is off when the person has not turned it on, whatever the network', () => {
    expect(filterView({ ...STOPPED, enabled: false, strictPrivateDns: true })).toEqual({
      state: 'off',
    });
  });

  it('is on while the tunnel runs', () => {
    expect(filterView(RUNNING)).toEqual({ state: 'on' });
  });

  it('is inactive while strict Private DNS sends the lookups around the tunnel', () => {
    expect(filterView({ ...RUNNING, strictPrivateDns: true })).toEqual({
      state: 'inactive',
      reason: 'private-dns',
    });
  });

  it.each([
    [{ stopReason: 'lists', otherVpn: true, consent: false }, 'lists'],
    [{ stopReason: 'revoked', otherVpn: true }, 'other-vpn'],
    [{ stopReason: 'revoked', consent: false }, 'consent'],
    [{ stopReason: 'no-consent', consent: false }, 'consent'],
    [{ stopReason: 'revoked' }, 'vpn-off'],
    [{ stopReason: 'boot-deferred' }, 'boot-deferred'],
    [{ stopReason: 'failed' }, 'stopped'],
    [{ stopReason: 'stopped' }, 'stopped'],
    [{ stopReason: null }, 'stopped'],
  ] as const)('gives the reason of a stopped filter %o: %s', (change, reason) => {
    const view = filterView({ ...STOPPED, ...change });

    expect(view).toEqual({ state: 'inactive', reason });
    expect(filterWarning(view)).toBe('inactive');
  });

  // It read as protecting on a network that blocks the resolvers, where no site opened.
  it('never says that it protects while no resolver answers', () => {
    const silent = filterView({ ...RUNNING, silence: 'no-answer' });
    expect(silent).toEqual({ state: 'no-answer' });
    expect(filterWarning(silent)).toBe('no-answer');
    const offline = filterView({ ...RUNNING, silence: 'offline' });
    expect(offline).toEqual({ state: 'offline' });
    expect(filterWarning(offline)).toBeNull();
    for (const view of [silent, offline, { state: 'on' } as const]) {
      expect(isFilterWanted(view)).toBe(true);
      expect(isFilterRunning(view)).toBe(true);
    }
    expect(isFilterRunning(filterView(STOPPED))).toBe(false);
    expect(filterView({ ...RUNNING, silence: 'no-answer', strictPrivateDns: true })).toEqual({
      state: 'inactive',
      reason: 'private-dns',
    });
    expect(filterView({ ...STOPPED, silence: 'no-answer' })).toEqual({
      state: 'inactive',
      reason: 'stopped',
    });
  });

  // The internet was cut, and flust said that the filter protected the phone.
  it('says so when Android refuses what does not go through the VPN', () => {
    const cut = filterView({ ...RUNNING, alwaysOn: true, lockdown: true, silence: 'no-answer' });
    expect(cut).toEqual({ state: 'lockdown' });
    expect(filterWarning(cut)).toBe('lockdown');
    expect(isFilterWanted(cut)).toBe(true);
    expect(isFilterRunning(cut)).toBe(true);
    expect(filterView({ ...RUNNING, alwaysOn: true, lockdown: false })).toEqual({ state: 'on' });
    expect(filterView({ ...STOPPED, lockdown: null })).toMatchObject({ state: 'inactive' });
  });

  // It read as off, and the screen then dropped the request to turn it off.
  it('is never off when its settings cannot be read', () => {
    const unread: FilterStatus = { ...RUNNING, enabled: null, youtubeStrict: null };
    expect(filterView(unread)).toEqual({ state: 'on' });
    expect(filterView({ ...unread, strictPrivateDns: true })).toEqual({
      state: 'inactive',
      reason: 'private-dns',
    });
    const stopped = { ...unread, running: false, stopReason: 'failed' } as const;
    const view = filterView(stopped);
    expect(view).toEqual({ state: 'inactive', reason: 'settings' });
    expect(filterWarning(view)).toBe('inactive');
    expect(isFilterWanted(view)).toBe(false);
    expect(isTurnedOn(stopped)).toBe(false);
    expect(showsUnusedAppsRow({ ...stopped, pausedIfUnused: true })).toBe(false);
  });

  it('gives no warning of a filter that runs or that is not there', () => {
    expect(filterWarning(filterView(RUNNING))).toBeNull();
    expect(filterWarning(filterView({ available: false }))).toBeNull();
  });
});

describe('the always-on row', () => {
  it('shows whether always-on names flust while the filter runs', () => {
    expect(alwaysOnValue({ ...RUNNING, alwaysOn: true })).toBe('on');
    expect(alwaysOnValue({ ...RUNNING, alwaysOn: false })).toBe('off');
  });

  it('shows no value when Android cannot tell, or without a filter', () => {
    expect(alwaysOnValue({ ...STOPPED, alwaysOn: null })).toBeNull();
    expect(alwaysOnValue({ available: false })).toBeNull();
  });

  it('points to the gear until always-on is known to name flust', () => {
    expect(showsAlwaysOnGear({ ...RUNNING, alwaysOn: false })).toBe(true);
    expect(showsAlwaysOnGear({ ...STOPPED, alwaysOn: null })).toBe(true);
    expect(showsAlwaysOnGear({ ...RUNNING, alwaysOn: true })).toBe(false);
    expect(showsAlwaysOnGear({ available: false })).toBe(false);
  });
});

describe('the unused apps row', () => {
  it('shows while the filter is wanted and Android would pause flust', () => {
    expect(showsUnusedAppsRow({ ...RUNNING, pausedIfUnused: true })).toBe(true);
    expect(showsUnusedAppsRow({ ...STOPPED, pausedIfUnused: true })).toBe(true);
  });

  it('goes away once the pause is off, where Android has none, or with the filter off', () => {
    expect(showsUnusedAppsRow({ ...RUNNING, pausedIfUnused: false })).toBe(false);
    expect(showsUnusedAppsRow({ ...RUNNING, pausedIfUnused: null })).toBe(false);
    expect(showsUnusedAppsRow({ ...STOPPED, enabled: false, pausedIfUnused: true })).toBe(false);
    expect(showsUnusedAppsRow({ available: false })).toBe(false);
  });
});

describe('the filter of either platform', () => {
  const iphone = (screenTime: ScreenTimeView) => ({ available: true, screenTime }) as const;

  it('takes the state of the iPhone as it was judged', () => {
    expect(filterView(iphone({ state: 'checking' }))).toEqual({ state: 'checking' });
    expect(filterView(iphone({ state: 'inactive', reason: 'removed' }))).toEqual({
      state: 'inactive',
      reason: 'removed',
    });
  });

  it('has the Android controls on Android only', () => {
    expect(vpnStatus(RUNNING)).toBe(RUNNING);
    expect(vpnStatus({ available: false })).toBeNull();
    expect(vpnStatus(iphone({ state: 'on' }))).toBeNull();
  });

  it('is turned on as soon as it is asked for on Android, and once it protects on the iPhone', () => {
    expect(isTurnedOn(STOPPED)).toBe(true);
    expect(isTurnedOn({ ...STOPPED, enabled: false })).toBe(false);
    expect(isTurnedOn({ available: false })).toBe(false);
    expect(isTurnedOn(iphone({ state: 'on' }))).toBe(true);
    expect(isTurnedOn(iphone({ state: 'inactive', reason: 'screen-time' }))).toBe(false);
    expect(isTurnedOn(iphone({ state: 'unconfirmed', held: true }))).toBe(false);
  });

  it('may be late on the iPhone while it is neither on, off nor being checked, and on Android in silence', () => {
    for (const late of [
      { state: 'unknown' },
      { state: 'inactive', reason: 'screen-time' },
      { state: 'unconfirmed', held: false },
      { state: 'unconfirmed-off' },
    ] as const) {
      expect(mayBeLate(iphone(late))).toBe(true);
    }
    for (const state of ['on', 'off', 'checking'] as const) {
      expect(mayBeLate(iphone({ state }))).toBe(false);
    }
    expect(mayBeLate(STOPPED)).toBe(false);
    expect(mayBeLate(RUNNING)).toBe(false);
    expect(mayBeLate({ ...RUNNING, silence: 'no-answer' })).toBe(true);
    expect(mayBeLate({ available: false })).toBe(false);
  });

  it('is wanted while it is on, inactive or not confirmed, and gives no alarm before it is known', () => {
    expect(isFilterWanted({ state: 'on' })).toBe(true);
    expect(isFilterWanted({ state: 'inactive', reason: 'removed' })).toBe(true);
    expect(isFilterWanted({ state: 'unconfirmed', held: true })).toBe(true);
    expect(filterWarning({ state: 'unconfirmed', held: true })).toBe('unconfirmed');
    for (const state of ['off', 'checking', 'unknown', 'unconfirmed-off'] as const) {
      expect(isFilterWanted({ state })).toBe(false);
      expect(filterWarning({ state })).toBeNull();
    }
  });
});
