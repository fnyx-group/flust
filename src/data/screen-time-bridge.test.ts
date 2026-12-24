import { createScreenTimeBridge, type NativeScreenTime } from '@/data/screen-time-bridge';
import { SCREEN_TIME_FAILURES } from '@/domain/screen-time';
import { err, ok } from '@/domain/result';
import { STEP_LIMIT_MS } from '@/lib/erase-steps';
import { createFakeScreenTime, hold, screenTimeError } from '@test/fakes/fake-screen-time';

function setUp(changes: Partial<NativeScreenTime> = {}) {
  const { phone, native } = createFakeScreenTime({ authorization: 'approved' });
  return { phone, bridge: createScreenTimeBridge({ ...native, ...changes }) };
}

describe('the Screen Time bridge', () => {
  it('reads the state', async () => {
    const { bridge } = setUp();
    expect(await bridge.read()).toEqual({ authorization: 'approved', policy: 'none' });
  });

  it.each([null, 'on', {}, { authorization: 'approved', policy: 'later' }])(
    'reads an answer it does not know as none (%j)',
    async (answer) => {
      const { bridge } = setUp({ getState: async () => answer });
      expect(await bridge.read()).toBeNull();
    },
  );

  it('reads an authorization it does not know as unknown', async () => {
    const { bridge } = setUp({
      getState: async () => ({ authorization: 'later', policy: 'current' }),
    });
    expect(await bridge.read()).toEqual({ authorization: 'unknown', policy: 'current' });
  });

  it('turns on, turns off and asks', async () => {
    const { bridge, phone } = setUp();
    expect(await bridge.request()).toEqual(ok('approved'));
    expect(await bridge.turnOn()).toEqual(ok(undefined));
    expect(phone.policy).toBe('current');
    expect(await bridge.turnOff()).toEqual(ok(undefined));
    expect(phone.policy).toBe('none');
  });

  it.each(SCREEN_TIME_FAILURES)('gives the failure %s', async (code) => {
    const { bridge } = setUp({ turnOn: () => Promise.reject(screenTimeError(code)) });
    expect(await bridge.turnOn()).toEqual(err(code));
  });

  it.each([screenTimeError('later'), new Error('no code')])(
    'gives any other failure as unavailable (%s)',
    async (error) => {
      const { bridge } = setUp({ requestAuthorization: () => Promise.reject(error) });
      expect(await bridge.request()).toEqual(err('unavailable'));
    },
  );
});

describe('the calls to Screen Time', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('wait for one another', async () => {
    let settle: () => void = () => undefined;
    const { bridge, phone } = setUp({
      turnOn: () => new Promise<void>((resolve) => void (settle = resolve)),
    });
    const on = bridge.turnOn();
    const read = bridge.read();
    await jest.advanceTimersByTimeAsync(0);
    expect(phone.calls).toEqual([]);

    settle();
    await Promise.all([on, read]);
    expect(phone.calls).toEqual(['getState']);
  });

  it('are given up when they take too long', async () => {
    const { bridge, phone } = setUp();
    phone.broken = { getState: 'never' };
    const read = bridge.read();
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    expect(await read).toBeNull();
  });

  // It would turn off, much later, a filter turned on since.
  it('never begin once given up', async () => {
    let settle: () => void = () => undefined;
    const { bridge, phone } = setUp({
      turnOn: () => new Promise<void>((resolve) => void (settle = resolve)),
    });
    const on = bridge.turnOn();
    await jest.advanceTimersByTimeAsync(1);
    const off = bridge.turnOff();
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    expect(await on).toEqual(err('unavailable'));
    expect(await off).toEqual(err('unavailable'));

    settle();
    await bridge.read();
    expect(phone.calls).toEqual(['getState']);
  });

  it('leave the person all the time they need in the dialog', async () => {
    let settle: (value: string) => void = () => undefined;
    const { bridge } = setUp({
      requestAuthorization: () => new Promise((resolve) => void (settle = resolve)),
    });
    const asked = bridge.request();
    await jest.advanceTimersByTimeAsync(20 * STEP_LIMIT_MS);
    settle('approved');
    expect(await asked).toEqual(ok('approved'));
  });

  it('keep their order while a request waits for its answer, and do not wait for it', async () => {
    const { bridge, phone } = setUp();
    const answer = hold(phone, 'requestAuthorization');
    const asked = bridge.request();
    await jest.advanceTimersByTimeAsync(0);
    const others = [bridge.turnOn(), bridge.read(), bridge.turnOff()];
    await jest.advanceTimersByTimeAsync(0);
    expect(await Promise.all(others)).toEqual([
      ok(undefined),
      { authorization: 'approved', policy: 'current' },
      ok(undefined),
    ]);
    expect(phone.calls).toEqual(['requestAuthorization', 'turnOn', 'getState', 'turnOff']);

    answer();
    expect(await asked).toEqual(ok('approved'));
  });

  it('go before a request asked after them', async () => {
    const { bridge, phone } = setUp();
    const release = hold(phone, 'turnOff');
    const off = bridge.turnOff();
    const asked = bridge.request();
    await jest.advanceTimersByTimeAsync(0);
    expect(phone.calls).toEqual(['turnOff']);

    release();
    await Promise.all([off, asked]);
    expect(phone.calls).toEqual(['turnOff', 'requestAuthorization']);
  });

  it('give one answer to the requests asked before it, then ask again', async () => {
    const { bridge, phone } = setUp();
    Object.assign(phone, { access: 'never', answers: 'close' });
    const answer = hold(phone, 'requestAuthorization');
    const asked = [bridge.request(), bridge.request()];
    await jest.advanceTimersByTimeAsync(0);
    answer();
    expect(await Promise.all(asked)).toEqual([err('canceled'), err('canceled')]);
    expect(phone.dialogs).toBe(1);

    await bridge.request();
    expect(phone.dialogs).toBe(2);
  });
});
