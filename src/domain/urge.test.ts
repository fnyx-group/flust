import * as fc from 'fast-check';

import { MS_PER_MINUTE, MS_PER_SECOND } from '@/domain/time';
import {
  countdownMs,
  countdownParts,
  isUrgeOutcome,
  URGE_OUTCOMES,
  COUNTDOWN_MS,
} from '@/domain/urge';

describe('countdownMs', () => {
  it('starts at 20 minutes and counts down with the time elapsed', () => {
    expect(countdownMs(0)).toBe(20 * MS_PER_MINUTE);
    expect(countdownMs(3 * MS_PER_MINUTE)).toBe(17 * MS_PER_MINUTE);
  });

  it('stays at zero once the time is over', () => {
    expect(countdownMs(COUNTDOWN_MS)).toBe(0);
    expect(countdownMs(3 * COUNTDOWN_MS)).toBe(0);
  });

  it('always lies between zero and the full countdown', async () => {
    await fc.assert(
      fc.property(fc.double({ noNaN: true }), (elapsed) => {
        const left = countdownMs(elapsed);
        return left >= 0 && left <= COUNTDOWN_MS;
      }),
    );
  });
});

describe('countdownParts', () => {
  it('rounds up to the second', () => {
    expect(countdownParts(COUNTDOWN_MS)).toEqual({ minutes: 20, seconds: 0 });
    expect(countdownParts(COUNTDOWN_MS - 400)).toEqual({ minutes: 20, seconds: 0 });
    expect(countdownParts(COUNTDOWN_MS - MS_PER_SECOND)).toEqual({ minutes: 19, seconds: 59 });
    expect(countdownParts(1)).toEqual({ minutes: 0, seconds: 1 });
    expect(countdownParts(0)).toEqual({ minutes: 0, seconds: 0 });
  });

  it('never goes below zero', () => {
    expect(countdownParts(-5)).toEqual({ minutes: 0, seconds: 0 });
  });
});

describe('urge outcomes', () => {
  it('recognize their own values only', () => {
    expect(URGE_OUTCOMES.every(isUrgeOutcome)).toBe(true);
    expect(isUrgeOutcome('relapse')).toBe(false);
    expect(isUrgeOutcome(null)).toBe(false);
  });
});
