import { FAST_DRAWING, SLOW_DRAWING } from '@/ui/motion';
import { crestAt, NO_PRESS, WAVE_WIDTH, wavePath } from '@/ui/wave';
import {
  homeWave,
  isAtRest,
  isRideAtRest,
  lockWave,
  nextRide,
  nextWave,
  onTheCrest,
  RIDE_MARGIN,
  ridingWave,
  SETTLES_SECONDS,
  settlingWave,
  WAVE_AWAKE_SECONDS,
  type Finger,
  type RideMotion,
  type WaveMotion,
} from '@/ui/wave-motion';

const AT_REST: WaveMotion = { moved: 0, pace: 0, awake: WAVE_AWAKE_SECONDS, press: NO_PRESS };

function after(seconds: number, from: WaveMotion, finger: Finger = null): WaveMotion[] {
  const motions = [from];
  for (let gone = 0; gone < seconds - SLOW_DRAWING / 2; gone += SLOW_DRAWING) {
    motions.push(nextWave(motions.at(-1) ?? from, finger, SLOW_DRAWING));
  }
  return motions.slice(1);
}
const last = (motions: WaveMotion[]) => motions.at(-1) ?? AT_REST;

describe('the rest of the wave', () => {
  it('comes after a minute without a finger, slowly, and not before', () => {
    const minute = after(WAVE_AWAKE_SECONDS, AT_REST);
    expect(minute.some(isAtRest)).toBe(false);
    expect(last(minute).pace).toBeCloseTo(1);
    const slowing = after(15, last(minute));
    expect(isAtRest(last(after(3, last(minute))))).toBe(false);
    expect(isAtRest(last(slowing))).toBe(true);
    const paces = slowing.map(({ pace }) => pace);
    expect(paces).toEqual([...paces].sort((a, b) => b - a));
  });

  it('never comes under a finger, and a minute after it', () => {
    const touched = after(200, AT_REST, { x: 100, y: 0 });
    expect(touched.some(isAtRest)).toBe(false);
    const alone = after(WAVE_AWAKE_SECONDS - 1, last(touched));
    expect(alone.some(isAtRest)).toBe(false);
    expect(isAtRest(last(after(20, last(alone))))).toBe(true);
  });

  it('is left from the shape it has, without a jolt', () => {
    const resting = last(after(80, AT_REST));
    const [first, ...rest] = after(4, { ...resting, awake: WAVE_AWAKE_SECONDS });
    expect((first?.moved ?? 0) - resting.moved).toBeLessThan(0.002);
    expect(last(rest).pace).toBeGreaterThan(0.9);
  });

  it('does not depend on how often it is drawn', () => {
    const slow = last(after(3, AT_REST));
    let fast = AT_REST;
    for (let step = 0; step < 180; step += 1) fast = nextWave(fast, null, FAST_DRAWING);
    expect(fast.pace).toBeCloseTo(slow.pace);
    expect(fast.moved).toBeCloseTo(slow.moved, 1);
  });
});

describe('the lines under a finger', () => {
  it('part in a moment and close more slowly, without going past', () => {
    const open = after(0.5, AT_REST, { x: 100, y: 10 });
    expect(last(open).press).toMatchObject({ x: 100, y: 10 });
    expect(last(open).press.depth).toBeGreaterThan(0.95);
    const closing = after(3, last(open));
    const depths = closing.map(({ press }) => press.depth);
    expect(depths[14]).toBeGreaterThan(0.3);
    expect(depths.at(-1)).toBeLessThan(0.01);
    expect(depths).toEqual([...depths].sort((a, b) => b - a));
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(0);
  });

  it('follow it rather than jump to it', () => {
    const open = last(after(0.5, AT_REST, { x: 100, y: 0 }));
    const { x } = nextWave(open, { x: 200, y: 0 }, SLOW_DRAWING).press;
    expect(x).toBeGreaterThan(110);
    expect(x).toBeLessThan(190);
    expect(last(after(0.5, open, { x: 200, y: 0 })).press.x).toBeCloseTo(200, 0);
  });
});

describe('the wave of the lock screen', () => {
  // The room on each side, in the lowest and the highest drawing it has.
  it.each([48, 80, 140])('stays in a drawing with %d points on each side', (room) => {
    const heights = Array.from({ length: 2_400 }, (_, half) => {
      const path = wavePath({ lines: 32, height: 2 * room }, lockWave(half / 2, room), NO_PRESS);
      const seen = crests(path).filter(({ x }) => x >= 0 && x <= WAVE_WIDTH);
      return Math.max(...seen.map(({ y }) => Math.abs(y - room))) / room;
    });
    expect(Math.max(...heights)).toBeLessThanOrEqual(1.005);
    expect(Math.max(...heights)).toBeGreaterThan(0.9);
  });

  it('is slower than the one of home', () => {
    const turned = (wave: typeof homeWave) => wave(30, 100).angle - wave(0, 100).angle;
    expect(turned(lockWave)).toBeGreaterThan(0);
    expect(turned(lockWave)).toBeLessThan(0.75 * turned(homeWave));
  });
});

describe('the wave of home', () => {
  const ROOM = 85.5;
  // Twenty minutes of movement.
  const moments = Array.from({ length: 2_400 }, (_, half) => half / 2);

  // How far from its middle it goes at each moment, in shares of the room.
  const heights = (room: number) =>
    moments
      .map((moved) => {
        const path = wavePath({ lines: 20, height: 2 * room }, homeWave(moved, room), NO_PRESS);
        // Past the edges of the screen, nothing shows.
        const seen = crests(path).filter(({ x }) => x >= 0 && x <= WAVE_WIDTH);
        return Math.max(...seen.map(({ y }) => Math.abs(y - room))) / room;
      })
      .sort((a, b) => a - b);

  it.each([30, 43, ROOM, 107, 117, 140])(
    'stays in a drawing with %d points on each side, and takes most of it',
    (room) => {
      const highest = heights(room).at(-1) ?? 0;
      expect(highest).toBeLessThanOrEqual(1.005);
      expect(highest).toBeGreaterThan(0.9);
    },
  );

  it('takes more of a low drawing than of a high one', () => {
    const usual = (room: number) => heights(room)[moments.length / 2] ?? 0;
    expect(usual(117)).toBeCloseTo(0.72, 1);
    expect(usual(43)).toBeGreaterThan(0.83);
  });

  it('does not come back to a shape it had', () => {
    const start = homeWave(0, ROOM);
    const closest = moments
      .filter((moved) => moved > 5)
      .map((moved) => {
        const { angle, fan, rise } = homeWave(moved, ROOM);
        const turn = Math.abs(Math.sin((angle - start.angle) / 2));
        return turn + Math.abs(fan - start.fan) + Math.abs(rise - start.rise);
      });
    expect(Math.min(...closest)).toBeGreaterThan(0.005);
  });

  it('moves slowly enough for the time between two drawings', () => {
    const places = (moved: number) =>
      crests(wavePath({ lines: 20, height: 2 * ROOM }, homeWave(moved, ROOM), NO_PRESS));
    for (const moved of moments.slice(0, 200)) {
      const before = places(moved);
      const steps = places(moved + SLOW_DRAWING).map(({ x, y }, dot) =>
        Math.hypot(x - (before[dot]?.x ?? 0), y - (before[dot]?.y ?? 0)),
      );
      expect(Math.max(...steps)).toBeLessThan(1.5);
    }
  });
});

describe('a wave that settles', () => {
  const HEIGHT = 300;
  const at = (moved: number) => settlingWave(moved, HEIGHT);
  const speed = (moved: number) => (at(moved + 0.01).angle - at(moved).angle) / 0.01;

  it('slows down to a drift, without a jolt as it gets there', () => {
    expect(speed(0)).toBeGreaterThan(2.5);
    const speeds = Array.from({ length: 80 }, (_, step) => speed(step / 10));
    speeds.slice(1).forEach((next, index) => {
      expect(next).toBeLessThan((speeds[index] ?? 0) + 1e-6);
    });
    expect(speed(SETTLES_SECONDS + 5)).toBeCloseTo(0.34);
    expect(speed(SETTLES_SECONDS - 0.02)).toBeCloseTo(0.34, 1);
  });

  it('ends nearly flat and keeps that shape', () => {
    expect(at(0).calm).toBe(0);
    expect(at(SETTLES_SECONDS).calm).toBeCloseTo(0.94);
    const { angle: _, ...settled } = at(SETTLES_SECONDS);
    expect(at(60)).toMatchObject(settled);
  });

  it('never leaves its drawing', () => {
    for (let moved = 0; moved < 12; moved += 0.05) {
      const seen = crests(wavePath({ lines: 42, height: HEIGHT }, at(moved), NO_PRESS)).filter(
        ({ x }) => x >= 0 && x <= WAVE_WIDTH,
      );
      expect(Math.min(...seen.map(({ y }) => y))).toBeGreaterThan(1);
      expect(Math.max(...seen.map(({ y }) => y))).toBeLessThan(HEIGHT - 1);
    }
  });
});

// Points along the lines, in points from the top left corner of the drawing.
function crests(path: string): { x: number; y: number }[] {
  return path
    .split('M')
    .slice(1)
    .flatMap((line) => {
      const numbers = (line.match(/-?\d+/g) ?? []).map((value) => Number(value) / 10);
      const [x = 0, y = 0, outX = 0, outY = 0, ...rest] = numbers;
      let from = { x, y };
      let out = { x: outX, y: outY };
      const dots: { x: number; y: number }[] = [];
      for (let index = 0; index < rest.length; index += 4) {
        const [backX = 0, backY = 0, endX = 0, endY = 0] = rest.slice(index, index + 4);
        for (let step = 0; step <= 12; step += 1) {
          const u = step / 12;
          const v = 1 - u;
          const at = (a: number, b: number, c: number, d: number) =>
            v ** 3 * a + 3 * v * v * u * b + 3 * v * u * u * c + u ** 3 * d;
          dots.push({ x: at(from.x, out.x, backX, endX), y: at(from.y, out.y, backY, endY) });
        }
        // The next curve goes on without a corner.
        from = { x: endX, y: endY };
        out = { x: 2 * endX - backX, y: 2 * endY - backY };
      }
      return dots;
    });
}

describe('the ride', () => {
  const start = onTheCrest(0, 0.8, WAVE_WIDTH / 2);
  function ridden(seconds: number, from: RideMotion, finger: number | null, rise = 0.8) {
    const rides = [from];
    for (let gone = 0; gone < seconds - SLOW_DRAWING / 2; gone += SLOW_DRAWING) {
      rides.push(nextRide(rides.at(-1) ?? from, finger, rise, SLOW_DRAWING));
    }
    return rides.slice(1);
  }
  const end = (rides: RideMotion[]) => rides.at(-1) ?? start;
  const overCrest = ({ moved, rise, x, y }: RideMotion) => y - crestAt(ridingWave(moved, rise), x);

  it('follows the finger, on the top of the wave', () => {
    const there = end(ridden(1, start, 300));
    expect(there.x).toBeCloseTo(300, 0);
    for (const ride of ridden(8, there, 300)) expect(Math.abs(overCrest(ride))).toBeLessThan(6);
  });

  it('drifts alone from side to side, far from the edges, without a jump', () => {
    const rides = ridden(WAVE_AWAKE_SECONDS, start, null);
    const places = rides.map(({ x }) => x);
    expect(Math.max(...places) - Math.min(...places)).toBeGreaterThan(100);
    expect(Math.min(...places)).toBeGreaterThan(RIDE_MARGIN);
    expect(Math.max(...places)).toBeLessThan(WAVE_WIDTH - RIDE_MARGIN);
    rides.slice(1).forEach((ride, index) => {
      expect(Math.abs(ride.x - (rides[index]?.x ?? 0))).toBeLessThan(5);
      expect(Math.abs(ride.y - (rides[index]?.y ?? 0))).toBeLessThan(8);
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
