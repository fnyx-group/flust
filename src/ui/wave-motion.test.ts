import { SLOW_DRAWING } from '@/ui/motion';
import { ballAt } from '@/ui/ride-veils';
import { sheetFor, wavePaths, type WaveShape, type WaveSheet } from '@/ui/wave';
import { WAVE_AWAKE_SECONDS } from '@/ui/wave-life';
import {
  AGITATED_SHARES,
  HOME_SHARES,
  homeWave,
  isRideAtRest,
  lockWave,
  nextRide,
  onTheCrest,
  RIDE_MARGIN,
  rideSheet,
  ridingWave,
  SETTLED_SHARES,
  SETTLES_SECONDS,
  settlingWave,
  type RideMotion,
} from '@/ui/wave-motion';
import { WAVE_WIDTH } from '@/ui/wave-path';
import { seenDots, veilsOf } from '@test/drawn-veils';

// How far the edges go, up or down, in some seconds.
function furthest(sheet: WaveSheet, from: WaveShape, to: WaveShape): number {
  const [before, after] = [from, to].map((shape) => seenDots(wavePaths(sheet, shape, [])));
  return Math.max(...(before ?? []).map(({ y }, dot) => Math.abs((after?.[dot]?.y ?? NaN) - y)));
}

describe('the waves of home and of the lock screen', () => {
  const sheet = sheetFor({ width: WAVE_WIDTH, height: 234 }, [HOME_SHARES]);

  it('go slowly enough for the time between two drawings', () => {
    for (const wave of [homeWave, lockWave]) {
      for (let moved = 0; moved < 200; moved += 1.3) {
        expect(furthest(sheet, wave(moved), wave(moved + SLOW_DRAWING))).toBeLessThan(0.8);
      }
    }
  });

  it('do not come back to a shape they had', () => {
    for (let moved = 5; moved < 1_200; moved += 0.5) {
      expect(furthest(sheet, homeWave(0), homeWave(moved))).toBeGreaterThan(2);
    }
  });

  it('are slower on the lock screen', () => {
    const goes = (wave: typeof homeWave) => wave(30).time - wave(0).time;
    expect(goes(lockWave)).toBeGreaterThan(0);
    expect(goes(lockWave)).toBeLessThan(0.75 * goes(homeWave));
  });
});

describe('a wave that settles', () => {
  const speed = (moved: number) =>
    (settlingWave(moved + 0.01).time - settlingWave(moved).time) / 0.01;

  it('slows down to a drift, without a jolt as it gets there', () => {
    expect(speed(0)).toBeGreaterThan(2.5);
    const speeds = Array.from({ length: 80 }, (_, step) => speed(step / 10));
    speeds.slice(1).forEach((next, index) => {
      expect(next).toBeLessThan((speeds[index] ?? 0) + 1e-6);
    });
    expect(speed(SETTLES_SECONDS + 5)).toBeCloseTo(0.6);
    expect(speed(SETTLES_SECONDS - 0.02)).toBeCloseTo(0.6, 1);
  });

  it('goes from one shape to the other, and keeps the last one', () => {
    expect(settlingWave(0)).toMatchObject(AGITATED_SHARES);
    for (const moved of [SETTLES_SECONDS, 60]) {
      const { swell, body } = settlingWave(moved);
      expect(swell).toBeCloseTo(SETTLED_SHARES.swell);
      expect(body).toBeCloseTo(SETTLED_SHARES.body);
    }
  });

  it('ends nearly level', () => {
    const sheet = sheetFor({ width: WAVE_WIDTH, height: 300 }, [AGITATED_SHARES, SETTLED_SHARES]);
    const slope = (moved: number) =>
      Math.max(
        ...veilsOf(wavePaths(sheet, settlingWave(moved), []))
          .flatMap(({ upper, lower }) => [upper, lower])
          .map((edge) => {
            const ys = edge.map(({ y }) => y);
            return Math.max(...ys) - Math.min(...ys);
          }),
      );
    expect(slope(0)).toBeGreaterThan(100);
    for (const moved of [7, 20, 60]) expect(slope(moved)).toBeLessThan(24);
  });
});

describe('the ride', () => {
  const sheet = rideSheet({ width: WAVE_WIDTH, height: 270 });
  const start = onTheCrest({ moved: 0, rise: 0.8, x: WAVE_WIDTH / 2 }, sheet);
  function ridden(seconds: number, from: RideMotion, finger: number | null, rise = 0.8) {
    const rides = [from];
    for (let gone = 0; gone < seconds - SLOW_DRAWING / 2; gone += SLOW_DRAWING) {
      rides.push(nextRide(rides.at(-1) ?? from, { finger, rise, sheet }, SLOW_DRAWING));
    }
    return rides.slice(1);
  }
  const end = (rides: RideMotion[]) => rides.at(-1) ?? start;
  const offCrest = ({ moved, rise, x, y }: RideMotion) =>
    Math.abs(y - ballAt(sheet, ridingWave(moved, rise), x));

  it('follows the finger, on the crest', () => {
    const there = end(ridden(1, start, 300));
    expect(there.x).toBeCloseTo(300, 0);
    for (const ride of ridden(8, there, 300)) expect(offCrest(ride)).toBeLessThan(0.1);
  });

  it('stays on it as the finger crosses the screen, without a jump', () => {
    const there = end(ridden(1, start, RIDE_MARGIN));
    const crossing = ridden(2, there, WAVE_WIDTH - RIDE_MARGIN);
    expect(end(crossing).x).toBeGreaterThan(300);
    for (const ride of crossing) expect(offCrest(ride)).toBeLessThan(0.1);
    crossing.slice(1).forEach((ride, index) => {
      // It goes down and up along the crest, never straight from one height to another.
      const { x = NaN, y = NaN } = crossing[index] ?? {};
      expect(Math.abs(ride.y - y)).toBeLessThan(1.5 * Math.abs(ride.x - x) + 3);
    });
  });

  it('drifts alone from side to side, far from the edges, without a jump', () => {
    const rides = ridden(WAVE_AWAKE_SECONDS, start, null);
    const places = rides.map(({ x }) => x);
    expect(Math.max(...places) - Math.min(...places)).toBeGreaterThan(100);
    expect(Math.min(...places)).toBeGreaterThan(RIDE_MARGIN);
    expect(Math.max(...places)).toBeLessThan(WAVE_WIDTH - RIDE_MARGIN);
    rides.slice(1).forEach((ride, index) => {
      expect(Math.abs(ride.x - (rides[index]?.x ?? NaN))).toBeLessThan(5);
      expect(Math.abs(ride.y - (rides[index]?.y ?? NaN))).toBeLessThan(5);
    });
  });

  it('rises and falls slowly to the height that is asked for', () => {
    const rises = ridden(3, start, null, 0.2).map(({ rise }) => rise);
    expect(rises).toEqual([...rises].sort((a, b) => b - a));
    expect(rises[0]).toBeGreaterThan(0.7);
    expect(rises.at(-1)).toBeCloseTo(0.2, 2);
  });

  it('rests after a minute alone, never under a finger', () => {
    const alone = ridden(WAVE_AWAKE_SECONDS + 15, start, null);
    expect(alone.slice(0, 1_700).some((ride) => isRideAtRest(ride, 0.8))).toBe(false);
    expect(isRideAtRest(end(alone), 0.8)).toBe(true);
    // Another height wakes it.
    expect(isRideAtRest(end(alone), 0.5)).toBe(false);
    expect(ridden(120, start, 100).some((ride) => isRideAtRest(ride, 0.8))).toBe(false);
  });
});
