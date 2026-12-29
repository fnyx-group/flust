import { act, render, screen } from '@testing-library/react-native';
import { Animated, StyleSheet, type ViewStyle } from 'react-native';

import { ClockContext } from '@/features/clock/clock-context';
import { createTickClock, type TickClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { BreathingFlower } from '@/features/emergency/breathing-flower';
import type { Motion } from '@/features/shared/use-motion';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({
  useMotion: () => mockMotion,
  useInView: () => mockMotion !== 'paused',
}));
jest.mock('@/features/emergency/keep-screen-on', () => ({ useKeepScreenOn: () => undefined }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// The clock of the screen itself, which ticks each second: between two ticks the text keeps the time
// of the last one.
let clock: TickClock;
const reach = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms - Date.now()));

const flower = () => (
  <ClockContext value={clock}>
    <BreathingFlower size={280} />
  </ClockContext>
);

const stop = jest.fn();
let timing: jest.SpyInstance;
const lastMove = () => timing.mock.lastCall?.[1] as Animated.TimingAnimationConfig;

function drawn() {
  const [area] = screen.container.queryAll(
    (node) => StyleSheet.flatten<ViewStyle>(node.props.style)?.transform !== undefined,
  );
  return StyleSheet.flatten<ViewStyle>(area?.props.style) ?? {};
}
// The value reaches the views once the effects have run.
async function become(motion: Motion, rerender: (element: React.ReactElement) => unknown) {
  mockMotion = motion;
  await rerender(flower());
  await act(async () => undefined);
}
const CLOSED = [{ scale: 0.79 }, { rotate: '-9deg' }];
const OPEN = [{ scale: 1 }, { rotate: '0deg' }];

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  clock = createTickClock(0, 1_000, {
    ...nativeClockDeps,
    watchActivity: () => () => undefined,
  });
  mockMotion = 'moving';
  stop.mockClear();
  timing = jest
    .spyOn(Animated, 'timing')
    .mockReturnValue({ start: jest.fn(), stop, reset: jest.fn() });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('opens for 4 seconds, rests on the hold and closes for 6, off the JavaScript thread', async () => {
  await render(flower());
  expect(lastMove()).toMatchObject({ toValue: 1, duration: 4_000, useNativeDriver: true });
  await reach(1_000);
  expect(timing).toHaveBeenCalledTimes(1);
  await reach(4_000);
  expect(timing).toHaveBeenCalledTimes(1);
  await reach(8_000);
  expect(timing).toHaveBeenCalledTimes(2);
  expect(lastMove()).toMatchObject({ toValue: 0, duration: 6_000, useNativeDriver: true });
});

it('stops when nobody sees it, and goes on from the time of the text', async () => {
  const { rerender } = await render(flower());
  mockMotion = 'paused';
  await rerender(flower());
  expect(stop).toHaveBeenCalledTimes(1);
  await reach(9_000);
  expect(timing).toHaveBeenCalledTimes(1);

  mockMotion = 'moving';
  await rerender(flower());
  expect(lastMove()).toMatchObject({ toValue: 0, duration: 5_000 });
});

it('starts again at the time of the return, between two ticks', async () => {
  const { rerender } = await render(flower());
  await reach(1_500);
  mockMotion = 'paused';
  await rerender(flower());
  await reach(2_900);
  mockMotion = 'moving';
  await rerender(flower());
  expect(lastMove()).toMatchObject({ toValue: 1, duration: 1_100 });
});

it('never moves with reduce motion on, while the text goes on', async () => {
  mockMotion = 'still';
  await render(flower());
  await reach(8_000);
  expect(timing).not.toHaveBeenCalled();
  expect(screen.getByText('emergency.breathing.exhale')).toBeOnTheScreen();
  expect(screen.getByLabelText('emergency.breathing.guide')).toHaveAccessibilityValue({
    text: 'emergency.breathing.exhale',
  });
});

it('is as open as the time says when it is back in view', async () => {
  const { rerender } = await render(flower());
  await become('paused', rerender);
  expect(drawn().transform).toEqual(CLOSED);
  await reach(5_000);
  await become('moving', rerender);
  expect(drawn().transform).toEqual(OPEN);

  await become('paused', rerender);
  // Halfway through the exhale.
  await reach(11_000);
  await become('moving', rerender);
  const [first] = drawn().transform as [{ scale: number }];
  expect(first.scale).toBeCloseTo((0.79 + 1) / 2);
});

it('stays open with reduce motion on, from the start or once it is turned on', async () => {
  mockMotion = 'still';
  const { rerender, unmount } = await render(flower());
  await become('still', rerender);
  expect(drawn().transform).toEqual(OPEN);
  await unmount();

  mockMotion = 'moving';
  const later = await render(flower());
  await reach(9_000);
  await become('still', later.rerender);
  expect(drawn().transform).toEqual(OPEN);
});

it('closes along the curve it opened with, slow at both ends', async () => {
  await render(flower());
  const inhale = lastMove().easing as (time: number) => number;
  await reach(8_000);
  const exhale = lastMove().easing as (time: number) => number;
  for (const time of [0, 0.1, 0.3, 0.5, 0.8, 1]) {
    expect(exhale(time)).toBeCloseTo(inhale(time));
  }
  expect(exhale(0.1)).toBeLessThan(0.05);
  expect(exhale(0.9)).toBeGreaterThan(0.95);
});

it('goes on along the same curve after a return, as if it had never stopped', async () => {
  const { rerender } = await render(flower());
  const whole = lastMove().easing as (time: number) => number;
  mockMotion = 'paused';
  await rerender(flower());
  await reach(1_000);
  mockMotion = 'moving';
  await rerender(flower());
  const rest = lastMove().easing as (time: number) => number;
  // Three seconds are left of the four.
  for (const time of [0, 0.3, 0.6, 1]) {
    const open = whole(0.25) + (1 - whole(0.25)) * rest(time);
    expect(open).toBeCloseTo(whole(0.25 + 0.75 * time));
  }
});

it('shows no flower until it knows whether it may move, then starts closed', async () => {
  mockMotion = 'unknown';
  const { rerender } = await render(flower());
  expect(drawn().opacity).toBe(0);
  mockMotion = 'moving';
  await rerender(flower());
  expect(drawn().opacity).toBeUndefined();
  expect(drawn().transform).toEqual(CLOSED);
});
