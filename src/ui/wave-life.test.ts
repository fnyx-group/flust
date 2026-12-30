import { FAST_DRAWING, SLOW_DRAWING } from '@/ui/motion';
import {
  isAtRest,
  nextWave,
  runsFast,
  TAP_SECONDS,
  tapDepth,
  tapWave,
  WAVE_AWAKE_SECONDS,
  type WaveMotion,
} from '@/ui/wave-life';

const AT_REST: WaveMotion = { moved: 0, pace: 0, awake: WAVE_AWAKE_SECONDS, rush: 0, taps: [] };

function after(seconds: number, from: WaveMotion, step = SLOW_DRAWING): WaveMotion[] {
  const motions = [from];
  for (let gone = 0; gone < seconds - step / 2; gone += step) {
    motions.push(nextWave(motions.at(-1) ?? from, step));
  }
  return motions.slice(1);
}
const last = (motions: WaveMotion[]) => motions.at(-1) ?? AT_REST;
const tapped = (from: WaveMotion, x = 100) => tapWave(from, { x, y: 10 });
const depth = ({ taps }: WaveMotion) => taps.reduce((sum, tap) => sum + tapDepth(tap), 0);

describe('the rest of the wave', () => {
  it('comes after a minute without a tap, slowly, and not before', () => {
    const minute = after(WAVE_AWAKE_SECONDS, AT_REST);
    expect(minute.some(isAtRest)).toBe(false);
    expect(last(minute).pace).toBeCloseTo(1);
    const slowing = after(15, last(minute));
    expect(isAtRest(last(after(3, last(minute))))).toBe(false);
    expect(isAtRest(last(slowing))).toBe(true);
    const paces = slowing.map(({ pace }) => pace);
    expect(paces).toEqual([...paces].sort((a, b) => b - a));
  });

  it('comes a minute after the last tap', () => {
    const touched = tapped(last(after(WAVE_AWAKE_SECONDS - 1, AT_REST)));
    const alone = after(WAVE_AWAKE_SECONDS - 1, touched);
    expect(alone.some(isAtRest)).toBe(false);
    expect(isAtRest(last(after(20, last(alone))))).toBe(true);
  });

  it('is left from the shape it has, without a jolt, by a tap too', () => {
    const resting = last(after(80, AT_REST));
    for (const leaving of [{ ...resting, awake: WAVE_AWAKE_SECONDS }, tapped(resting)]) {
      const [first, ...rest] = after(4, leaving);
      expect((first?.moved ?? 0) - resting.moved).toBeLessThan(0.002);
      expect(last(rest).pace).toBeGreaterThan(0.9);
    }
  });

  it('does not depend on how often it is drawn', () => {
    const [slow, fast] = [SLOW_DRAWING, FAST_DRAWING].map((step) =>
      last(after(2, tapped(AT_REST), step)),
    );
    expect(fast?.pace).toBeCloseTo(slow?.pace ?? NaN);
    expect(fast?.moved).toBeCloseTo(slow?.moved ?? NaN, 1);
    expect(depth(fast ?? AT_REST)).toBeCloseTo(depth(slow ?? AT_REST));
  });
});

describe('a tap', () => {
  it('shows in a moment, fades in about a second and a half, then is gone', () => {
    const depths = after(TAP_SECONDS + 0.1, tapped(AT_REST), FAST_DRAWING).map(depth);
    const highest = Math.max(...depths);
    expect(depths.indexOf(highest)).toBeLessThan(0.3 / FAST_DRAWING);
    expect(highest).toBeGreaterThan(0.7);
    expect(depths[Math.round(1.5 / FAST_DRAWING)]).toBeLessThan(0.3 * highest);
    // Never back up.
    const fading = depths.slice(depths.indexOf(highest));
    expect(fading).toEqual([...fading].sort((a, b) => b - a));
    expect(depths.at(-1)).toBe(0);
  });

  it('makes the wave go about twice as fast, for a moment', () => {
    const going = last(after(10, AT_REST));
    const speed = (from: WaveMotion) => (nextWave(from, 0.01).moved - from.moved) / 0.01;
    expect(speed(going)).toBeCloseTo(1, 1);
    expect(speed(tapped(going))).toBeCloseTo(2.1, 1);
    expect(speed(last(after(3, tapped(going))))).toBeLessThan(1.05);
  });

  it('is drawn more often while it runs', () => {
    expect(runsFast(AT_REST)).toBe(false);
    const running = after(2, tapped(AT_REST));
    expect(running.slice(0, 40).every(runsFast)).toBe(true);
    expect(runsFast(last(running))).toBe(false);
  });

  it('adds up with others, up to four', () => {
    const one = last(after(0.2, tapped(AT_REST)));
    const two = last(after(0.2, tapped(tapped(AT_REST), 200)));
    expect(depth(two)).toBeCloseTo(2 * depth(one));
    let many = AT_REST;
    for (let count = 0; count < 30; count += 1) many = last(after(0.1, tapped(many)));
    expect(many.taps.length).toBeLessThan(9);
    expect(last(after(0.4, many)).taps).toHaveLength(4);
  });

  it('takes the place of the oldest one without a jump', () => {
    let four = AT_REST;
    for (let count = 0; count < 4; count += 1) four = last(after(0.1, tapped(four, 100 * count)));
    const [oldest] = four.taps;
    if (oldest === undefined) throw new Error('No tap.');
    const next = after(0.4, tapped(four), FAST_DRAWING);
    const depths = next.map(({ taps }) => {
      const same = taps.find(({ x }) => x === oldest.x && taps[0]?.x === x);
      return same === undefined ? 0 : tapDepth(same);
    });
    expect(depths[0]).toBeGreaterThan(0.6 * tapDepth(oldest));
    expect(depths.at(-1)).toBeLessThan(0.02);
  });
});
