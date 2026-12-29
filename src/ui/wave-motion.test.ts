import { FAST_DRAWING, SLOW_DRAWING } from '@/ui/motion';
import { NO_PRESS, WAVE_WIDTH, wavePath } from '@/ui/wave';
import {
  homeWave,
  isAtRest,
  nextWave,
  WAVE_AWAKE_SECONDS,
  type Finger,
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

// Points along the lines, in points from the top left corner of the drawing.
function crests(path: string): { x: number; y: number }[] {
  return path
    .split('M')
    .slice(1)
    .flatMap((line) => {
      const n = (line.match(/-?\d+/g) ?? []).map((value) => Number(value) / 10);
      const [ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0, dx = 0, dy = 0] = n;
      const [fx = 0, fy = 0, gx = 0, gy = 0] = n.slice(8);
      const curves = [
        [ax, ay, bx, by, cx, cy, dx, dy],
        [dx, dy, 2 * dx - cx, 2 * dy - cy, fx, fy, gx, gy],
      ] as const;
      return curves.flatMap(([x0, y0, x1, y1, x2, y2, x3, y3]) =>
        Array.from({ length: 13 }, (_, step) => {
          const u = step / 12;
          const v = 1 - u;
          const at = (p: number, q: number, r: number, s: number) =>
            v ** 3 * p + 3 * v * v * u * q + 3 * v * u * u * r + u ** 3 * s;
          return { x: at(x0, x1, x2, x3), y: at(y0, y1, y2, y3) };
        }),
      );
    });
}
