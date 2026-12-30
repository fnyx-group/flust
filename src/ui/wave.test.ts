import * as fc from 'fast-check';

import { sheetFor, wavePaths } from '@/ui/wave';
import type { WaveTap } from '@/ui/wave-life';
import { AGITATED_SHARES, HOME_SHARES, homeWave, SETTLED_SHARES } from '@/ui/wave-motion';
import { WAVE_WIDTH } from '@/ui/wave-path';
import { veilNames } from '@/ui/wave-shade';
import { heightAt, seenDots, veilsOf } from '@test/drawn-veils';

const HOME = [HOME_SHARES];
// On a screen as wide as the drawing, unless a test says otherwise.
const sheetOf = (height: number, width = WAVE_WIDTH) => sheetFor({ width, height }, HOME);
const sheet = sheetOf(234);

const time = fc.double({ min: 0, max: 4_000, noNaN: true });
const place = fc.double({ min: 0, max: WAVE_WIDTH, noNaN: true });
const share = fc.double({ min: 0, max: 1, noNaN: true });
// Anywhere on a drawing 1 point high, at any moment.
const tap = fc.record({
  x: place,
  y: fc.double({ min: -0.5, max: 0.5, noNaN: true }),
  age: fc.double({ min: 0, max: 3, noNaN: true }),
  strength: share,
});
const onto = (height: number, taps: readonly WaveTap[]) =>
  taps.map((one) => ({ ...one, y: one.y * height }));

// The veils of the mock-up, by its own formulas, in points around its middle: the ends of each one,
// without what keeps it from being too thin.
const MOCK_UP = [
  { y: -46, a: 30, l: 74, w: 0.46, p: 0, thick: 52 },
  { y: -14, a: 34, l: 88, w: -0.36, p: 1.7, thick: 58 },
  { y: 14, a: 28, l: 69, w: 0.5, p: 3.4, thick: 46 },
  { y: 30, a: 24, l: 97, w: -0.42, p: 5, thick: 34 },
].map(({ y, a, l, w, p, thick }, index) => (x: number, t: number) => {
  const one =
    y - thick / 2 + a * Math.sin(x / l - t * w + p) + 6 * Math.sin(x / 41 + t * 0.3 + index);
  const other = y + thick / 2 + a * 0.9 * Math.sin(x / (l * 0.86) - t * w * 0.9 + p + 0.9);
  return { top: Math.min(one, other), bottom: Math.max(one, other) };
});

describe('the veils of the wave', () => {
  it('are the ones of the mock-up, which only get thicker where they were very thin', () => {
    for (let moved = 0; moved < 200; moved += 7.3) {
      const shape = homeWave(moved);
      const drawn = veilsOf(wavePaths(sheet, shape, []), 12);
      const onDrawing = (y: number) => 117 + (y - sheet.middle) * sheet.scale;
      drawn.forEach(({ upper, lower }, index) => {
        for (let x = 0; x <= WAVE_WIDTH; x += 10) {
          const ends = MOCK_UP[index]?.(x, shape.time) ?? { top: NaN, bottom: NaN };
          const [top, bottom] = [heightAt(upper, x), heightAt(lower, x)];
          const wide = ends.bottom - ends.top > 30;
          const near = wide ? 1.2 : 6;
          expect(Math.abs(top - onDrawing(ends.top))).toBeLessThan(near);
          expect(Math.abs(bottom - onDrawing(ends.bottom))).toBeLessThan(near);
          expect(bottom - top).toBeGreaterThan((ends.bottom - ends.top) * sheet.scale - 0.8);
        }
      });
    }
  });

  it('are four, from one edge of the screen to the other and closed', () => {
    const paths = wavePaths(sheet, homeWave(3), []);
    expect(paths).toHaveLength(veilNames.length);
    for (const path of paths) expect(path).toMatch(/^M[-\d CS]+L[-\d CS]+Z$/);
    for (const { upper, lower } of veilsOf(paths)) {
      for (const edge of [upper, lower]) {
        const xs = edge.map(({ x }) => x);
        expect(Math.min(...xs)).toBeLessThan(0);
        expect(Math.max(...xs)).toBeGreaterThan(WAVE_WIDTH);
      }
    }
  });

  it('never leave their height, and take nearly all of it', () => {
    for (const height of [40, 60, 96, 150, 234, 340]) {
      const tight = sheetOf(height);
      const used: number[] = [];
      for (let moved = 0; moved < 1_500; moved += 6.1) {
        const ys = seenDots(wavePaths(tight, homeWave(moved), [])).map(({ y }) => y);
        const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
        expect(top).toBeGreaterThan(-0.1);
        expect(bottom).toBeLessThan(height + 0.1);
        used.push((bottom - top) / height);
      }
      expect(used.sort((a, b) => a - b)[used.length >> 1]).toBeGreaterThan(0.85);
    }
  });

  it('never leave it from one shape to another either', async () => {
    const [from, to] = [AGITATED_SHARES, SETTLED_SHARES];
    const between = sheetFor({ width: WAVE_WIDTH, height: 200 }, [from, to]);
    await fc.assert(
      fc.property(time, share, (at, way) => {
        const shape = {
          time: at,
          swell: from.swell + (to.swell - from.swell) * way,
          body: from.body + (to.body - from.body) * way,
        };
        const ys = seenDots(wavePaths(between, shape, [])).map(({ y }) => y);
        return Math.min(...ys) > -0.1 && Math.max(...ys) < 200.1;
      }),
    );
  });

  it('stay short to write, since a phone reads them at each drawing', () => {
    expect(wavePaths(sheet, homeWave(3), []).join('').length).toBeLessThan(3_500);
  });
});

describe('a tap on the wave', () => {
  const at = { x: 150, y: 0, age: 0.2, strength: 1 };
  const shape = homeWave(5);
  const edges = (taps: readonly WaveTap[]) =>
    veilsOf(wavePaths(sheet, shape, taps)).flatMap(({ upper, lower }) => [upper, lower]);
  const moves = (taps: readonly WaveTap[], x: number) => {
    const before = edges([]);
    return edges(taps).map((edge, index) => {
      const from = heightAt(before[index] ?? [], x) - 117;
      return { from, by: heightAt(edge, x) - 117 - from };
    });
  };

  it('sends what is over it up, and what is under it down', () => {
    for (const { from, by } of moves([at], 150)) {
      if (Math.abs(from) > 5) expect(by * Math.sign(from)).toBeGreaterThan(1);
    }
    expect(Math.max(...moves([at], 150).map(({ by }) => Math.abs(by)))).toBeGreaterThan(15);
  });

  it('leaves alone what is far from it, then reaches both sides', () => {
    const most = (age: number, x: number) =>
      Math.max(...moves([{ ...at, age }], x).map(({ by }) => Math.abs(by)));
    for (const far of [20, 280]) {
      expect(most(0.1, far)).toBeLessThan(1.5);
      expect(most(0.9, far)).toBeGreaterThan(4);
    }
  });

  it('comes without a jump, and goes away', () => {
    for (const age of [0, 3]) {
      for (let x = 0; x <= WAVE_WIDTH; x += 30) {
        for (const { by } of moves([{ ...at, age }], x)) expect(Math.abs(by)).toBeLessThan(0.3);
      }
    }
  });

  it('leaves no kink where the finger was, at any age', () => {
    for (let age = 0; age < 1.5; age += 0.05) {
      for (const edge of edges([{ ...at, age }])) {
        const slopes = [-6, -3, 0, 3].map(
          (from) => (heightAt(edge, 150 + from + 3) - heightAt(edge, 150 + from)) / 3,
        );
        slopes.slice(1).forEach((slope, index) => {
          expect(Math.abs(slope - (slopes[index] ?? NaN))).toBeLessThan(0.2);
        });
      }
    }
  });

  it('adds up with others in the same place', () => {
    const most = (taps: readonly WaveTap[]) =>
      Math.max(...moves(taps, 150).map(({ by }) => Math.abs(by)));
    const [one, two, four] = [1, 2, 4].map((count) =>
      most(Array.from({ length: count }, () => at)),
    );
    expect(two).toBeGreaterThan(1.3 * (one ?? NaN));
    expect(four).toBeGreaterThan(two ?? NaN);
  });

  it.each([40, 91, 150, 234])(
    'never sends a veil out of a drawing %d points high, nor one edge past another, with four of them',
    async (height) => {
      const tight = sheetOf(height);
      await fc.assert(
        fc.property(time, fc.array(tap, { minLength: 1, maxLength: 4 }), (moved, taps) => {
          const here = onto(height, taps);
          const calm = veilsOf(wavePaths(tight, homeWave(moved), []));
          const parted = veilsOf(wavePaths(tight, homeWave(moved), here));
          for (let x = 0; x <= WAVE_WIDTH; x += 15) {
            const heights = (veils: typeof calm) =>
              veils.flatMap(({ upper, lower }) => [heightAt(upper, x), heightAt(lower, x)]);
            const before = heights(calm);
            const after = heights(parted);
            for (const y of after) if (y < -0.3 || y > height + 0.3) return false;
            // What was clearly over something else still is.
            for (const [one, y] of before.entries()) {
              for (const [other, under] of before.entries()) {
                if (under - y < 3) continue;
                if ((after[other] ?? NaN) <= (after[one] ?? NaN)) return false;
              }
            }
          }
          return true;
        }),
      );
    },
  );
});

// Under about three points, an edge of a veil next to the other one looks like a line. Counted on the
// screen, where a narrow one makes the drawing smaller.
describe.each([320, 360, 390])('on a screen %d points wide', (width) => {
  const point = width / WAVE_WIDTH;
  const age = fc.double({ min: 0, max: 1.5, noNaN: true });
  // In the same place, one after another, as quick taps are.
  const quick = fc.record({ x: place, y: fc.double({ min: -0.5, max: 0.5, noNaN: true }), age });

  it.each(
    [40, 80, 86, 150, 234].flatMap((height) => [0, 1, 4].map((count) => [height, count] as const)),
  )('no veil is as thin as a line, %d points high, after %d taps', async (height, count) => {
    const tight = sheetOf(height, width);
    await fc.assert(
      fc.property(
        time,
        quick,
        fc.double({ min: 0, max: 0.3, noNaN: true }),
        (moved, one, apart) => {
          const taps = Array.from({ length: count }, (_, tapped) => ({
            x: one.x,
            y: one.y * tight.height,
            age: one.age + tapped * apart,
            strength: 1,
          }));
          let [thinnest, out] = [Infinity, 0];
          for (const { upper, lower } of veilsOf(wavePaths(tight, homeWave(moved), taps))) {
            for (let x = 0; x <= WAVE_WIDTH; x += 6) {
              const [top, bottom] = [heightAt(upper, x) * point, heightAt(lower, x) * point];
              thinnest = Math.min(thinnest, bottom - top);
              out = Math.max(out, -top, bottom - height);
            }
          }
          expect(thinnest).toBeGreaterThan(3);
          expect(out).toBeLessThan(0.1);
        },
      ),
      { numRuns: 300 },
    );
  });
});
