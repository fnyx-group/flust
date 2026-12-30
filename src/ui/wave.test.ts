import * as fc from 'fast-check';

import {
  crestAt,
  NO_PRESS,
  WAVE_UNIT,
  WAVE_WIDTH,
  waveLines,
  wavePath,
  type WaveShape,
} from '@/ui/wave';
import { homeWave } from '@/ui/wave-motion';

type Dot = { x: number; y: number };

// The control points of each line, in points: three for each curve, after the start. S leaves out the
// first one, which mirrors the last one of the curve before.
function linesOf(path: string): Dot[][] {
  return path
    .split('M')
    .slice(1)
    .map((line) => {
      const dots: Dot[] = [];
      for (const [, command, numbers = ''] of `M${line}`.matchAll(/([MCS])([^MCS]+)/g)) {
        const values = numbers
          .trim()
          .split(' ')
          .map((value) => Number(value) / WAVE_UNIT);
        const read = values.flatMap((x, index) =>
          index % 2 === 0 ? [{ x, y: values[index + 1] ?? NaN }] : [],
        );
        const [before, last] = dots.slice(-2);
        if (command === 'S' && before !== undefined && last !== undefined) {
          dots.push({ x: 2 * last.x - before.x, y: 2 * last.y - before.y });
        }
        dots.push(...read);
      }
      return dots;
    });
}

// Points along a line, from its curves.
function along(line: Dot[], steps = 24): Dot[] {
  const dots: Dot[] = [];
  for (let curve = 0; curve + 3 < line.length; curve += 3) {
    const [a, b, c, d] = line.slice(curve, curve + 4) as [Dot, Dot, Dot, Dot];
    for (let step = 0; step <= steps; step += 1) {
      const u = step / steps;
      const v = 1 - u;
      const at = (key: keyof Dot) =>
        v ** 3 * a[key] + 3 * v * v * u * b[key] + 3 * v * u * u * c[key] + u ** 3 * d[key];
      dots.push({ x: at('x'), y: at('y') });
    }
  }
  return dots;
}

function heightAt(line: Dot[], x: number): number {
  const dots = along(line);
  const index = dots.findIndex((dot) => dot.x >= x);
  const [before, after] = [dots[index - 1], dots[index]];
  if (before === undefined || after === undefined) return NaN;
  return before.y + ((after.y - before.y) * (x - before.x)) / (after.x - before.x || 1);
}

const sheet = { lines: 5, height: 200 };
const wave: WaveShape = { angle: 0, fan: 1, rise: 1, calm: 0 };
const share = fc.double({ min: 0, max: 1, noNaN: true });
const angle = fc.double({ min: 0, max: 100, noNaN: true });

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
    const [first] = linesOf(wavePath(sheet, wave, NO_PRESS));
    // The first line of the mock-up, whose middle is 72 points from its top.
    const design = [
      [-14, 87],
      [51, 90],
      [131, 183],
      [191, 72],
      [251, -39],
      [309, 29],
      [411, 72],
    ].map(([x = 0, y = 0]) => ({ x, y: y - 72 + 100 }));
    expect(first).toEqual(design);
  });

  it('goes past both edges, whatever the moment', async () => {
    await fc.assert(
      fc.property(angle, share, (at, calm) => {
        for (const line of linesOf(wavePath(sheet, { ...wave, angle: at, calm }, NO_PRESS))) {
          expect(line[0]?.x).toBeLessThan(0);
          expect(line.at(-1)?.x).toBeGreaterThan(WAVE_WIDTH);
        }
      }),
    );
  });

  it('moves each line on its own', () => {
    const places = (at: number) =>
      linesOf(wavePath(sheet, { ...wave, angle: at }, NO_PRESS)).map((line) => heightAt(line, 100));
    const before = places(1);
    const moves = places(1.2).map((y, line) => (y - (before[line] ?? 0)).toFixed(1));
    expect(new Set(moves).size).toBe(sheet.lines);
  });

  it('comes back to the same shape after a full circle', () => {
    const [once, twice] = [1, 1 + 2 * Math.PI].map((at) =>
      wavePath(sheet, { ...wave, angle: at }, NO_PRESS),
    );
    expect(twice).toBe(once);
  });

  it('ends as parallel lines that hardly wave', () => {
    const calm = linesOf(wavePath(sheet, { ...wave, angle: 2, calm: 1 }, NO_PRESS));
    for (const x of [20, 200, 370]) {
      const ys = calm.map((line) => heightAt(line, x));
      const gaps = ys.slice(1).map((y, index) => y - (ys[index] ?? 0));
      for (const gap of gaps) expect(Math.abs(gap - (200 * 0.56) / 4)).toBeLessThan(4);
    }
    for (const line of calm) {
      const ys = along(line).map(({ y }) => y);
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(16);
    }
  });

  it('draws a single line without a hole in its numbers', () => {
    expect(wavePath({ lines: 1, height: 200 }, wave, NO_PRESS)).not.toMatch(/NaN|Infinity/);
  });

  it('stays short, since a phone reads it at each drawing', () => {
    const most = { lines: 50, height: 171 };
    expect(wavePath(most, wave, NO_PRESS).length).toBeLessThan(3_500);
    expect(wavePath(most, wave, { x: 200, y: 0, depth: 1 }).length).toBeLessThan(10_000);
  });
});

describe('a finger on the wave', () => {
  const press = { x: 150, y: 0, depth: 1 };
  const still = linesOf(wavePath(sheet, wave, NO_PRESS));
  const parted = linesOf(wavePath(sheet, wave, press));
  const heights = (lines: Dot[][], x: number) => lines.map((line) => heightAt(line, x));

  it('pushes the lines away from it, up and down', () => {
    const before = heights(still, 150);
    heights(parted, 150).forEach((y, line) => {
      const away = (before[line] ?? 0) - 100;
      if (Math.abs(away) > 5)
        expect((y - (before[line] ?? 0)) * Math.sign(away)).toBeGreaterThan(5);
    });
  });

  it('leaves the lines far from it where they were', () => {
    const before = heights(still, 380);
    heights(parted, 380).forEach((y, line) => {
      expect(Math.abs(y - (before[line] ?? 0))).toBeLessThan(2);
    });
  });

  it('starts without a jump: a light press is the wave itself', () => {
    const light = linesOf(wavePath(sheet, wave, { ...press, depth: 0.0041 }));
    for (const x of [40, 150, 260]) {
      const before = heights(still, x);
      heights(light, x).forEach((y, line) => {
        expect(Math.abs(y - (before[line] ?? 0))).toBeLessThan(0.5);
      });
    }
  });

  // Half a point is the most that may show as cut.
  it.each([60, 80, 100, 143, 200, 234])(
    'never pushes a line out of a drawing %d points high',
    async (height) => {
      await fc.assert(
        fc.property(
          fc.double({ min: 0, max: 1_200, noNaN: true }),
          fc.double({ min: 0, max: WAVE_WIDTH, noNaN: true }),
          fc.double({ min: -0.5, max: 0.5, noNaN: true }),
          (moved, x, y) => {
            const press = { x, y: y * height, depth: 1 };
            const path = wavePath({ lines: 8, height }, homeWave(moved, height / 2), press);
            for (const dot of linesOf(path).flatMap((line) => along(line, 6))) {
              // Past the edges of the screen, nothing shows.
              if (dot.x < 0 || dot.x > WAVE_WIDTH) continue;
              expect(dot.y).toBeGreaterThan(-0.6);
              expect(dot.y).toBeLessThan(height + 0.6);
            }
          },
        ),
      );
    },
  );
});

it('knows the top of the wave anywhere, as it is drawn', async () => {
  const lines = { lines: 35, height: 270 };
  await fc.assert(
    fc.property(
      angle,
      fc.double({ min: 0.1, max: 1, noNaN: true }),
      fc.double({ min: 0, max: WAVE_WIDTH, noNaN: true }),
      (at, rise, x) => {
        const shape = { angle: at, fan: 1.3, rise, calm: 0 };
        const drawn = linesOf(wavePath(lines, shape, NO_PRESS)).map((line) => heightAt(line, x));
        expect(Math.abs(135 + crestAt(shape, x) - Math.min(...drawn))).toBeLessThan(1.5);
      },
    ),
  );
});
