import { cruise, curves, eased, inDegrees, turning } from '@/ui/motion';

it.each(Object.entries(curves))('goes from rest to its end without passing it, %s', (_, curve) => {
  const values = Array.from({ length: 101 }, (__, step) => curve(step / 100));
  expect(values[0]).toBeCloseTo(0);
  expect(values.at(-1)).toBeCloseTo(1);
  expect(values).toEqual([...values].sort((a, b) => a - b));
});

describe('a cruise', () => {
  const curve = cruise(0.2);
  const STEP = 0.001;
  const speeds = Array.from(
    { length: 1 / STEP },
    (_, step) => (curve((step + 1) * STEP) - curve(step * STEP)) / STEP,
  );

  it('goes from one end to the other', () => {
    expect(curve(0)).toBeCloseTo(0);
    expect(curve(1)).toBeCloseTo(1);
  });

  it('leaves from rest and comes back to rest, at one speed in between', () => {
    expect(speeds[0]).toBeCloseTo(0, 2);
    expect(speeds.at(-1)).toBeCloseTo(0, 2);
    const cruising = speeds.slice(200, 800);
    expect(Math.max(...cruising) - Math.min(...cruising)).toBeCloseTo(0, 6);
  });

  it('never changes speed at once', () => {
    const jolts = speeds.slice(1).map((speed, index) => Math.abs(speed - (speeds[index] ?? 0)));
    expect(Math.max(...jolts)).toBeLessThan(0.02);
  });
});

describe('what the native driver gets', () => {
  it('is the ease out of a part of the time, and still outside it', () => {
    const { inputRange, outputRange, extrapolate } = eased({ start: 0.2, end: 0.7 }, [4, 10]);
    expect([inputRange[0], inputRange.at(-1)]).toEqual([0.2, 0.7]);
    expect([outputRange[0], outputRange.at(-1)]).toEqual([4, 10]);
    expect(extrapolate).toBe('clamp');
    // Halfway, an ease out is already past the middle.
    expect(outputRange[outputRange.length >> 1]).toBeGreaterThan(8);
  });

  it('comes back to where a turn started', () => {
    const { outputRange } = turning((angle) => Math.sin(angle));
    expect(outputRange.at(-1)).toBeCloseTo(outputRange[0] ?? NaN);
    expect(Math.max(...outputRange)).toBeCloseTo(1);
    expect(Math.min(...outputRange)).toBeCloseTo(-1);
  });

  it('writes degrees without an exponent, which the platforms do not read', () => {
    const { outputRange } = inDegrees(turning((angle) => 1e-9 * Math.sin(angle)));
    for (const degrees of outputRange) expect(degrees).toMatch(/^-?\d+\.\d{3}deg$/);
  });
});
