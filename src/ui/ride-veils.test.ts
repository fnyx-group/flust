import * as fc from 'fast-check';

import { SLOW_DRAWING } from '@/ui/motion';
import { ballAt, BALL, ridePaths } from '@/ui/ride-veils';
import { RIDE_MARGIN, rideSheet, ridingWave } from '@/ui/wave-motion';
import { WAVE_WIDTH } from '@/ui/wave-path';
import { veilNames } from '@/ui/wave-shade';
import { heightAt, veilsOf } from '@test/drawn-veils';

const SIZES = [
  { width: 320, height: 120 },
  { width: 360, height: 200 },
  { width: 390, height: 270 },
];
const time = fc.double({ min: 0, max: 4_000, noNaN: true });
const rise = fc.double({ min: 0, max: 1, noNaN: true });

// The upper edge of the first veil, the one at the back, is the crest.
const drawn = (size: (typeof SIZES)[number], moved: number, asked: number) =>
  veilsOf(ridePaths(rideSheet(size), ridingWave(moved, asked)), 8);

describe.each(SIZES)('the wave to ride, $width by $height points', (size) => {
  const point = size.width / WAVE_WIDTH;

  it('has no veil over its crest, at any moment and at any height', async () => {
    await fc.assert(
      fc.property(time, rise, (moved, asked) => {
        const veils = drawn(size, moved, asked);
        const crest = veils[0]?.upper ?? [];
        expect(veils).toHaveLength(veilNames.length);
        const under = [veils[0]?.lower ?? []];
        for (const { upper, lower } of veils.slice(1)) under.push(upper, lower);
        let least = Infinity;
        for (let x = 0; x <= WAVE_WIDTH; x += 6) {
          for (const edge of under) least = Math.min(least, heightAt(edge, x) - heightAt(crest, x));
        }
        expect(least).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it('never leaves its height nor gets as thin as a line', async () => {
    await fc.assert(
      fc.property(time, rise, (moved, asked) => {
        let [thinnest, top, bottom] = [Infinity, Infinity, 0];
        for (const { upper, lower } of drawn(size, moved, asked)) {
          for (let x = 0; x <= WAVE_WIDTH; x += 6) {
            const [from, to] = [heightAt(upper, x) * point, heightAt(lower, x) * point];
            thinnest = Math.min(thinnest, to - from);
            top = Math.min(top, from);
            bottom = Math.max(bottom, to);
          }
        }
        expect(thinnest).toBeGreaterThan(3);
        // The ball has its room over it.
        expect(top).toBeGreaterThan(BALL);
        expect(bottom).toBeLessThan(size.height + 0.1);
      }),
    );
  });

  it('has its ball on the crest, whole under the top of the drawing', async () => {
    const sheet = rideSheet(size);
    const place = fc.double({ min: RIDE_MARGIN, max: WAVE_WIDTH - RIDE_MARGIN, noNaN: true });
    await fc.assert(
      fc.property(time, rise, place, (moved, asked, x) => {
        const crest = drawn(size, moved, asked)[0]?.upper ?? [];
        const y = sheet.height / 2 + ballAt(sheet, ridingWave(moved, asked), x);
        const away = Math.min(...crest.map((dot) => Math.hypot(dot.x - x, dot.y - y))) * point;
        // It neither cuts into the wave nor floats over it.
        expect(away).toBeGreaterThan(BALL / 2);
        expect(away).toBeLessThan(BALL / 2 + 3);
        expect(y).toBeLessThan(heightAt(crest, x));
        expect(y * point - BALL / 2).toBeGreaterThan(3);
      }),
    );
  });

  it('is clearly higher as it rises', () => {
    const [low = NaN, middle = NaN, high = NaN] = [0.2, 0.65, 1].map((asked) => {
      const ys = Array.from({ length: 40 }, (_, moment) =>
        (drawn(size, moment, asked)[0]?.upper ?? []).map(({ y }) => y * point),
      ).flat();
      return Math.max(...ys) - Math.min(...ys);
    });
    expect(middle).toBeGreaterThan(2 * low);
    expect(high).toBeGreaterThan(1.3 * middle);
    expect(high).toBeGreaterThan(size.height * 0.35);
  });
});

it('has one swell, whose crest goes by from one side to the other', () => {
  const size = { width: 390, height: 270 };
  for (let moved = 0; moved < 60; moved += 0.7) {
    const ys = (drawn(size, moved, 1)[0]?.upper ?? []).map(({ y }) => y);
    const tops = ys.filter(
      (y, dot) => dot > 0 && y < (ys[dot - 1] ?? -1) && y <= (ys[dot + 1] ?? -1),
    );
    expect(tops.length).toBeLessThanOrEqual(1);
  }
});

it('goes slowly enough for the time between two drawings', () => {
  const size = { width: 390, height: 270 };
  const edges = (moved: number) =>
    drawn(size, moved, 1).flatMap(({ upper, lower }) => [...upper, ...lower]);
  for (let moved = 0; moved < 120; moved += 1.1) {
    const after = edges(moved + SLOW_DRAWING);
    const goes = edges(moved).map(({ y }, dot) => Math.abs((after[dot]?.y ?? NaN) - y));
    expect(Math.max(...goes)).toBeLessThan(1.3);
  }
});
