import { WAVE_BOX, waveLines, wavePath } from '@/ui/wave';

const linesOf = (path: string) =>
  path
    .split('M')
    .slice(1)
    .map((line) => (line.match(/-?\d+/g) ?? []).map(Number));

describe('the lines of the wave', () => {
  it('grow with the total clean days, and stop at 54', () => {
    expect([0, 1, 27, 54, 55, 4000].map(waveLines)).toEqual([20, 21, 35, 50, 50, 50]);
  });

  it('are as many as at the start for a total that cannot be', () => {
    expect(waveLines(-3)).toBe(20);
  });
});

describe('the path of the wave', () => {
  it('draws the lines of the design', () => {
    const lines = linesOf(wavePath(3));
    expect(lines).toHaveLength(3);
    // The first line: 87 points from the top of the mock-up, then its two curves.
    expect(lines[0]).toEqual([-140, 848, 510, 874, 1310, 1674, 1910, 719, 3090, 349, 4110, 719]);
  });

  // Room to slide by at least 13 points on each side.
  it('goes past both edges', () => {
    for (const line of linesOf(wavePath(50))) {
      expect(line[0]).toBeLessThanOrEqual(-130);
      expect(line.at(-2)).toBeGreaterThanOrEqual(WAVE_BOX.width + 130);
    }
  });

  it('draws a single line without a hole in its numbers', () => {
    expect(wavePath(1)).not.toMatch(/NaN|Infinity/);
  });

  it('stays short: a phone reads it once', () => {
    expect(wavePath(50).length).toBeLessThan(4_000);
  });
});
