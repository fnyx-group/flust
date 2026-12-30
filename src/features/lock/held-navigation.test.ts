import { MS_PER_MINUTE } from '@/domain/time';
import { hold, isLocked, onReleased, setLocked, takeHeld } from '@/features/lock/held-navigation';

const mockClock = { now: 0 };
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => mockClock.now },
}));

beforeEach(() => {
  mockClock.now = 60 * MS_PER_MINUTE;
});
afterEach(() => {
  setLocked(false);
  takeHeld();
});

describe('held navigation', () => {
  it('holds a tap that arrives while locked, and releases it on unlock', () => {
    const released = jest.fn(takeHeld);
    const stop = onReleased(released);
    setLocked(true);
    expect(isLocked()).toBe(true);

    hold('/check-in');
    expect(released).not.toHaveBeenCalled();
    setLocked(false);

    expect(released.mock.results).toEqual([{ type: 'return', value: '/check-in' }]);
    expect(takeHeld()).toBeNull();
    stop();
  });

  it('keeps only the latest request', () => {
    setLocked(true);
    hold('/');
    hold('/check-in');
    expect(takeHeld()).toBe('/check-in');
  });

  it('drops what no one took at the unlock, rather than open it at the next one', () => {
    setLocked(true);
    hold('/emergency');
    setLocked(false);
    expect(takeHeld()).toBeNull();

    const released = jest.fn();
    const stop = onReleased(released);
    setLocked(true);
    setLocked(false);
    expect(released).not.toHaveBeenCalled();
    stop();
  });

  it('forgets a request after five minutes, whatever the date of the phone', () => {
    hold('/check-in');
    mockClock.now += 5 * MS_PER_MINUTE;
    expect(takeHeld()).toBe('/check-in');

    hold('/check-in');
    mockClock.now += 5 * MS_PER_MINUTE + 1;
    expect(takeHeld()).toBeNull();
  });

  it('counts from the tap, not from when it is held', () => {
    hold('/emergency', mockClock.now - 5 * MS_PER_MINUTE - 1);
    expect(takeHeld()).toBeNull();
  });

  it('keeps a request when the clock cannot be read', () => {
    hold('/emergency');
    mockClock.now = 0;
    expect(takeHeld()).toBe('/emergency');
    hold('/emergency');
    mockClock.now = 60 * MS_PER_MINUTE;
    expect(takeHeld()).toBe('/emergency');
  });

  it('tells no one on unlock when nothing is held', () => {
    const released = jest.fn();
    const stop = onReleased(released);
    setLocked(true);
    setLocked(false);
    expect(released).not.toHaveBeenCalled();
    stop();
  });
});
