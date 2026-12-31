import { SLOW_DRAWING } from '@/ui/motion';
import { READ_SHARES, READ_WAVE_STILL_AT, readWave, type ReadWaveName } from '@/ui/read-waves';
import { bentWavePaths, sheetFor } from '@/ui/wave';
import { edgeStops, WAVE_WIDTH } from '@/ui/wave-path';
import { heightAt, seenDots, veilsOf } from '@test/drawn-veils';

const NAMES: readonly ReadWaveName[] = ['calms', 'opens', 'passes', 'level'];
const HEIGHT = 236;
const sheet = sheetFor({ width: WAVE_WIDTH, height: HEIGHT }, READ_SHARES);
const drawn = (name: ReadWaveName, moved: number) => bentWavePaths(sheet, readWave(name, moved));

// How high the whole wave is at one place.
function tallAt(name: ReadWaveName, moved: number, x: number): number {
  const veils = veilsOf(drawn(name, moved));
  const top = Math.min(...veils.map(({ upper }) => heightAt(upper, x)));
  return Math.max(...veils.map(({ lower }) => heightAt(lower, x))) - top;
}
const meanTall = (name: ReadWaveName, x: number) => {
  const moments = Array.from({ length: 60 }, (_, step) => step * 1.7);
  return moments.reduce((sum, moved) => sum + tallAt(name, moved, x), 0) / moments.length;
};

describe.each(NAMES)('the wave that %s', (name) => {
  it.each([
    [320, 120],
    [360, 180],
    [390, HEIGHT],
  ])(
    'never leaves its height and has no veil as thin as a line, on %d by %d points',
    (width, height) => {
      const point = width / WAVE_WIDTH;
      const tight = sheetFor({ width, height }, READ_SHARES);
      for (let moved = 0; moved < 300; moved += 1.3) {
        const paths = bentWavePaths(tight, readWave(name, moved));
        const ys = seenDots(paths).map(({ y }) => y * point);
        expect(Math.min(...ys)).toBeGreaterThan(-0.1);
        expect(Math.max(...ys)).toBeLessThan(height + 0.1);
        for (const { upper, lower } of veilsOf(paths)) {
          for (let x = 0; x <= WAVE_WIDTH; x += 13) {
            expect((heightAt(lower, x) - heightAt(upper, x)) * point).toBeGreaterThan(3);
          }
        }
      }
    },
  );

  it('goes slowly enough for the time between two drawings', () => {
    for (let moved = 0; moved < 60; moved += 0.7) {
      const [before, after] = [moved, moved + SLOW_DRAWING].map((at) => seenDots(drawn(name, at)));
      const steps = (before ?? []).map(({ y }, dot) => Math.abs((after?.[dot]?.y ?? NaN) - y));
      expect(Math.max(...steps)).toBeLessThan(0.8);
    }
  });

  // The pieces of an edge are right at both ends only with the slope of the shape itself.
  it('knows how much its shape changes from one place to the next', () => {
    for (const moved of [0, 3, READ_WAVE_STILL_AT, 9]) {
      const places = readWave(name, moved);
      places.slice(1).forEach((place, index) => {
        const before = places[index] ?? place;
        const across = (edgeStops[index + 1] ?? NaN) - (edgeStops[index] ?? NaN);
        for (const [share, slope] of [
          ['swell', 'swellSlope'],
          ['body', 'bodySlope'],
        ] as const) {
          const mean = (before[slope] + place[slope]) / 2;
          expect((place[share] - before[share]) / across).toBeCloseTo(mean, 2);
        }
      });
    }
  });
});

it('calms down from one side to the other', () => {
  expect(meanTall('calms', 30)).toBeGreaterThan(2 * meanTall('calms', 360));
});

it('is narrow in the middle and opens on both sides', () => {
  for (const side of [30, 360]) {
    expect(meanTall('opens', side)).toBeGreaterThan(2 * meanTall('opens', WAVE_WIDTH / 2));
  }
});

it('goes up in the middle, then down, and again', () => {
  const tall = (moved: number) => tallAt('passes', moved, WAVE_WIDTH / 2);
  for (const turn of [0, 16]) {
    const [low = NaN, high = NaN, after = NaN] = [0, READ_WAVE_STILL_AT, 15.5].map((at) =>
      tall(turn + at),
    );
    expect(high).toBeGreaterThan(2 * low);
    expect(high).toBeGreaterThan(2 * after);
  }
});

it('stays low from side to side', () => {
  for (const x of [30, 195, 360]) expect(meanTall('level', x)).toBeLessThan(HEIGHT / 2);
});
