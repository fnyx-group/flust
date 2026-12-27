import { act, render, screen } from '@testing-library/react-native';
import { Animated, Dimensions, StyleSheet, type ViewStyle } from 'react-native';

import { MS_PER_DAY } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import type { TickClock } from '@/features/clock/minute-clock';
import { HomeWave } from '@/features/home/home-wave';
import type { Motion } from '@/features/shared/use-motion';
import { boardWidth } from '@/ui/theme';
import { WAVE_MARGIN, WAVE_WIDTH } from '@/ui/wave';
import { journeyOf } from '@test/arbitraries';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));

// The window of the tests.
const WIDTH = Dimensions.get('window').width;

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
const lastMove = () => timing.mock.lastCall as [Animated.Value, Animated.TimingAnimationConfig];

// Where the drawing is, after `turns`.
const reach = (turns: number) => act(async () => lastMove()[0].setValue(turns));

type Place = { translateX: number; translateY: number; rotate: string; scaleY: number };

function place(): Place {
  const sea = screen.container.queryAll((node) => {
    const { transform } = StyleSheet.flatten<ViewStyle>(node.props.style) ?? {};
    return Array.isArray(transform);
  })[0];
  const { transform } = StyleSheet.flatten<ViewStyle>(sea?.props.style) ?? {};
  return Object.assign({}, ...(transform as object[])) as Place;
}

beforeEach(() => {
  mockMotion = 'moving';
  start.mockClear();
  stop.mockClear();
  timing = jest.spyOn(Animated, 'timing').mockReturnValue({ start, stop, reset: jest.fn() });
});
afterEach(() => jest.restoreAllMocks());

it('swells off the JavaScript thread for 35 seconds, and comes to rest where it started', async () => {
  await render(wave());
  const still = place();
  expect(start).toHaveBeenCalledTimes(1);
  expect(lastMove()[1]).toMatchObject({ toValue: 2, duration: 35_000, useNativeDriver: true });
  await reach(0.25);
  expect(place()).not.toEqual(still);
  await reach(2);
  expect(place()).toEqual(still);
});

it('always has something that moves, so that it never stops at a turn', async () => {
  await render(wave());
  const steps = 48;
  const places: Place[] = [];
  for (let step = 0; step <= steps; step += 1) {
    await reach(step / steps);
    places.push(place());
  }
  const moves = places.slice(1).map((next, index) => {
    const before = places[index] as Place;
    return (
      Math.abs(next.translateX - before.translateX) +
      Math.abs(next.translateY - before.translateY) +
      100 * Math.abs(next.scaleY - before.scaleY)
    );
  });
  expect(Math.min(...moves)).toBeGreaterThan(0.25 * Math.max(...moves));
});

it('never shows the ends of its lines', async () => {
  await render(wave());
  for (const turns of [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875]) {
    await reach(turns);
    const { translateX, rotate } = place();
    // The lean also moves the ends sideways, by a share of the height.
    const sideways =
      Math.abs(translateX) + 60 * Math.sin((Math.abs(parseFloat(rotate)) * Math.PI) / 180);
    const least = (Math.min(WAVE_MARGIN.left, WAVE_MARGIN.right) * boardWidth) / WAVE_WIDTH;
    expect(sideways * (boardWidth / WIDTH)).toBeLessThan(least);
  }
});

it('stops when nobody sees it, and leaves from there when it is back in view', async () => {
  const seen = jest.spyOn(performance, 'now').mockReturnValue(0);
  const { rerender } = await render(wave());
  await reach(0.6);
  seen.mockReturnValue(11_900);
  const left = place();
  mockMotion = 'paused';
  await rerender(wave());
  expect(stop).toHaveBeenCalledTimes(1);
  mockMotion = 'moving';
  await rerender(wave());
  expect(start).toHaveBeenCalledTimes(2);
  expect(place()).toEqual(left);
  // A whole number of turns, about two further, is the shape at rest.
  expect(lastMove()[1]).toMatchObject({ toValue: 3, duration: 35_000 });
});

it('starts nothing once it is gone', async () => {
  const { unmount } = await render(wave());
  await unmount();
  expect(stop).toHaveBeenCalledTimes(1);
});

it.each<Motion>(['still', 'unknown', 'paused'])('does not move while %s', async (motion) => {
  mockMotion = motion;
  await render(wave());
  expect(start).not.toHaveBeenCalled();
});

it('goes back to its shape at rest when reduce motion is turned on', async () => {
  const { rerender } = await render(wave());
  const still = place();
  await reach(0.6);
  mockMotion = 'still';
  await rerender(wave());
  expect(stop).toHaveBeenCalledTimes(1);
  await rerender(wave());
  expect(place()).toEqual(still);
});
