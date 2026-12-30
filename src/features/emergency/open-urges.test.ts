import { URGE_WAVE_MS } from '@/domain/urge';
import {
  isUrgeOver,
  readUrgeClock,
  registerUrge,
  replaceUrge,
} from '@/features/emergency/open-urges';

const mockClock = { now: 0 };
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => mockClock.now },
}));

beforeEach(() => {
  mockClock.now = 5_000;
});

describe('the open urge screens', () => {
  it('are over once their countdown is, each on its own', () => {
    const closeOld = registerUrge('old', { openedAt: readUrgeClock(), replace: jest.fn() });
    mockClock.now += URGE_WAVE_MS - 1;
    expect(isUrgeOver('old')).toBe(false);
    mockClock.now += 1;
    const closeNew = registerUrge('new', { openedAt: readUrgeClock(), replace: jest.fn() });

    expect(isUrgeOver('old')).toBe(true);
    expect(isUrgeOver('new')).toBe(false);
    closeOld();
    closeNew();
    expect(isUrgeOver('old')).toBe(false);
  });

  it('are not over while the clock cannot be read', () => {
    const close = registerUrge('old', { openedAt: 5_000, replace: jest.fn() });
    mockClock.now = 0;
    expect(isUrgeOver('old')).toBe(false);
    close();
  });

  it('are replaced by their key', () => {
    const replace = jest.fn();
    const close = registerUrge('old', { openedAt: 5_000, replace });
    replaceUrge('other');
    expect(replace).not.toHaveBeenCalled();
    replaceUrge('old');
    expect(replace).toHaveBeenCalledTimes(1);
    close();
  });
});
