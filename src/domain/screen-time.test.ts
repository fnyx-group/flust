import {
  countsAsWanted,
  SCREEN_TIME_FAILURES,
  SCREEN_TIME_PROBLEMS,
  screenTimeProblem,
  screenTimeView,
  type ScreenTimePolicy,
  type ScreenTimeState,
} from '@/domain/screen-time';

const ON: ScreenTimeState = { authorization: 'approved', policy: 'current' };

describe('the state of the iPhone filter', () => {
  it.each([null, 'off'] as const)('is off with nothing there (saved: %s)', (saved) => {
    expect(screenTimeView({ authorization: 'approved', policy: 'none' }, saved)).toEqual({
      state: 'off',
    });
  });

  // Nobody who never turned it on, or who turned it off earlier, meets a doubt at each launch.
  it.each([null, 'off'] as const)('is off before the access settles too (saved: %s)', (saved) => {
    for (const authorization of ['not-determined', 'unknown'] as const) {
      expect(screenTimeView({ authorization, policy: 'none' }, saved)).toEqual({ state: 'off' });
    }
  });

  it('is not said to be off when the access cannot tell, and the store holds it or was just cleared', () => {
    for (const authorization of ['not-determined', 'unknown'] as const) {
      const doubt = { state: 'unconfirmed-off' };
      expect(screenTimeView({ authorization, policy: 'current' }, 'off')).toEqual(doubt);
      expect(screenTimeView({ authorization, policy: 'none' }, 'off', true)).toEqual(doubt);
    }
  });

  it('can come back only when it was turned off with the access denied and is still there', () => {
    const denied = (policy: ScreenTimePolicy) => ({ authorization: 'denied', policy }) as const;
    expect(screenTimeView(denied('current'), 'off')).toEqual({ state: 'off', held: true });
    expect(screenTimeView(denied('none'), 'off')).toEqual({ state: 'off' });
    expect(screenTimeView(denied('current'), null)).toEqual({ state: 'off' });
  });

  it.each(['current', 'other'] as const)(
    'is on with the authorization and a policy (%s)',
    (policy) => {
      expect(screenTimeView({ ...ON, policy }, 'on')).toEqual({ state: 'on' });
    },
  );

  it('is inactive when the access is denied, whatever the store holds', () => {
    for (const policy of ['none', 'current', 'other'] as const) {
      expect(screenTimeView({ authorization: 'denied', policy }, 'on')).toEqual({
        state: 'inactive',
        reason: 'screen-time',
      });
    }
  });

  it.each(['not-determined', 'unknown'] as const)(
    'is neither on nor inactive when the authorization reads as %s, and says what the store holds',
    (authorization) => {
      const view = (policy: ScreenTimePolicy) => screenTimeView({ authorization, policy }, 'on');
      expect(view('none')).toEqual({ state: 'unconfirmed', held: false });
      expect(view('current')).toEqual({ state: 'unconfirmed', held: true });
      expect(view('other')).toEqual({ state: 'unconfirmed', held: true });
    },
  );

  it('is inactive when the store no longer holds it', () => {
    expect(screenTimeView({ ...ON, policy: 'none' }, 'on')).toEqual({
      state: 'inactive',
      reason: 'removed',
    });
  });
});

describe('a filter found in the store', () => {
  it.each([
    ['approved', true, true],
    ['not-determined', true, false],
    ['unknown', true, false],
    ['denied', false, false],
  ] as const)(
    'counts as wanted when the authorization reads as %s: %s with no choice, %s once turned off',
    (authorization, unsaved, off) => {
      const found = { authorization, policy: 'current' } as const;
      expect(countsAsWanted(found, null)).toBe(unsaved);
      expect(countsAsWanted(found, 'off')).toBe(off);
      expect(countsAsWanted(found, 'on')).toBe(true);
      expect(countsAsWanted({ ...found, policy: 'none' }, null)).toBe(false);
      expect(countsAsWanted({ ...found, policy: 'none' }, 'off')).toBe(false);
    },
  );
});

describe('a failure to turn on', () => {
  it('is no problem when the person closed the dialog', () => {
    expect(screenTimeProblem('canceled')).toBeNull();
  });

  it('keeps what the person can act on, and groups the rest', () => {
    const shown = SCREEN_TIME_FAILURES.map(screenTimeProblem).filter((one) => one !== null);
    expect(new Set(shown)).toEqual(new Set(SCREEN_TIME_PROBLEMS));
    expect(screenTimeProblem('no-passcode')).toBe('no-passcode');
    for (const own of ['bad-domains', 'not-applied', 'not-restored', 'interrupted'] as const) {
      expect(screenTimeProblem(own)).toBe('unavailable');
    }
  });
});
