import { WAVE_MARGIN, WAVE_WIDTH, waveLines, wavePath } from '@/ui/wave';

const linesOf = (path: string) =>
  path
    .split('M')
    .slice(1)
    .map((line) => (line.match(/-?\d+/g) ?? []).map(Number));

describe('the lines of the wave', () => {
  it('grow with the first six ranks', () => {
    expect([0, 1, 3, 6, 12].map((ranks) => waveLines(ranks, 155))).toEqual([20, 25, 35, 50, 50]);
  });

  it('are fewer in a low wave, never under 20', () => {
    expect([155, 100, 60, 30].map((height) => waveLines(6, height))).toEqual([50, 33, 20, 20]);
  });
});

describe('the path of the wave', () => {
  it('draws the lines of the design', () => {
    const lines = linesOf(wavePath(3, 1550));
    expect(lines).toHaveLength(3);
    // The first line: 87 points from the top of the mock-up, then its two curves.
    expect(lines[0]).toEqual([-140, 848, 510, 874, 1310, 1674, 1910, 719, 3090, 349, 4110, 719]);
  });

  it('goes past both edges by its margins', () => {
    for (const line of linesOf(wavePath(50, 1550))) {
      expect(line[0]).toBe(-WAVE_MARGIN.left);
      expect(line.at(-2)).toBe(WAVE_WIDTH + WAVE_MARGIN.right);
    }
  });

  it('gets flatter in a lower box, at the same width', () => {
    const [high] = linesOf(wavePath(1, 1550));
    const [low] = linesOf(wavePath(1, 775));
    high?.forEach((value, index) =>
      expect(low?.[index]).toBeCloseTo(index % 2 === 0 ? value : value / 2, -1),
    );
  });

  it('draws a single line without a hole in its numbers', () => {
    expect(wavePath(1, 1550)).not.toMatch(/NaN|Infinity/);
  });

  it('stays short: a phone reads it once', () => {
    expect(wavePath(50, 1550).length).toBeLessThan(4_000);
  });
});
