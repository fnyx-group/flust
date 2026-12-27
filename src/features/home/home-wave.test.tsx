import { render } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { MS_PER_DAY } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import type { TickClock } from '@/features/clock/minute-clock';
import { HomeWave } from '@/features/home/home-wave';
import type { Motion } from '@/features/shared/use-motion';
import { journeyOf } from '@test/arbitraries';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));

const NOW = Date.UTC(2026, 11, 18, 12);
const clock: TickClock = { now: () => NOW, exactNow: () => NOW, subscribe: () => () => undefined };
const journey = journeyOf(NOW - 9 * MS_PER_DAY);
const wave = () => (
  <ClockContext value={clock}>
    <HomeWave journey={journey} unlockedRanks={[]} height={120} />
  </ClockContext>
);

const start = jest.fn();
const stop = jest.fn();
let timing: jest.SpyInstance;

beforeEach(() => {
  mockMotion = 'moving';
  start.mockClear();
  stop.mockClear();
  timing = jest.spyOn(Animated, 'timing');
  jest.spyOn(Animated, 'sequence').mockReturnValue({ start, stop, reset: jest.fn() });
});
afterEach(() => jest.restoreAllMocks());

it('swells off the JavaScript thread, for a short time, and comes to rest', async () => {
  await render(wave());
  expect(start).toHaveBeenCalledTimes(1);
  const swings = timing.mock.calls.map(([, config]) => config as Animated.TimingAnimationConfig);
  expect(swings.every((swing) => swing.useNativeDriver)).toBe(true);
  expect(swings.reduce((total, swing) => total + (swing.duration ?? 0), 0)).toBe(35_000);
  expect(swings.at(-1)?.toValue).toBe(0);
});

it('stops when nobody sees it, and starts again when it is back in view', async () => {
  const { rerender } = await render(wave());
  mockMotion = 'paused';
  await rerender(wave());
  expect(stop).toHaveBeenCalledTimes(1);
  mockMotion = 'moving';
  await rerender(wave());
  expect(start).toHaveBeenCalledTimes(2);
});

it('never moves with reduce motion on', async () => {
  mockMotion = 'still';
  await render(wave());
  expect(start).not.toHaveBeenCalled();
});
