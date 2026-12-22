import { readFilterClock } from '@/features/filter/filter-clock';
import { flustPrivacy } from '@/features/shared/flust-privacy';

jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: jest.fn(), bootCount: jest.fn() },
}));

const native = flustPrivacy as unknown as { elapsedMs: jest.Mock; bootCount: jest.Mock };

function throws() {
  throw new Error('No clock');
}

describe('readFilterClock', () => {
  beforeEach(() => {
    native.elapsedMs.mockReset().mockReturnValue(90_000.75);
    native.bootCount.mockReset().mockReturnValue(4);
  });

  it('reads the date, whole milliseconds since boot, and the boot count', () => {
    expect(readFilterClock()).toEqual({ wall: expect.any(Number), elapsed: 90_000, boot: 4 });
  });

  it('has no boot count where the platform gives none', () => {
    native.bootCount.mockReturnValue(-1);
    expect(readFilterClock()).toMatchObject({ elapsed: 90_000, boot: null });
    native.bootCount.mockImplementation(throws);
    expect(readFilterClock()).toMatchObject({ elapsed: 90_000, boot: null });
  });

  // A failed read of the iOS clock answers 0. Saved, it would count the phone's whole uptime.
  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('is null when the clock says %s', (ms) => {
    native.elapsedMs.mockReturnValue(ms);
    expect(readFilterClock()).toBeNull();
  });

  it('is null when the clock throws', () => {
    native.elapsedMs.mockImplementation(throws);
    expect(readFilterClock()).toBeNull();
  });
});
