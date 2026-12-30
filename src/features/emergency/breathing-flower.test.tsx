import { act, render, screen } from '@testing-library/react-native';
import { Animated, StyleSheet, type ViewStyle } from 'react-native';

import type { RhythmId } from '@/domain/breathing';
import { ClockContext } from '@/features/clock/clock-context';
import { createTickClock, type TickClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { closedShare, outerSize } from '@/features/emergency/breathing-drawing';
import { BreathingFlower } from '@/features/emergency/breathing-flower';
import type { Motion } from '@/features/shared/use-motion';
import { curves } from '@/ui/motion';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({
  useMotion: () => mockMotion,
  useInView: () => mockMotion !== 'paused',
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// The clock of the screen itself, which ticks each second: between two ticks the text keeps the time
// of the last one.
let clock: TickClock;
const reach = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms - Date.now()));

let rhythm: RhythmId;
const flower = () => (
  <ClockContext value={clock}>
    <BreathingFlower size={280} rhythm={rhythm} known />
  </ClockContext>
);

const stop = jest.fn();
let timing: jest.SpyInstance;
type MoveConfig = Animated.TimingAnimationConfig;
const lastMove = () => timing.mock.lastCall?.[1] as Animated.TimingAnimationConfig;
// The curve that the flower follows, from the start of a movement to its end.
const curveOf = (move: Animated.TimingAnimationConfig) => move.easing as (time: number) => number;

const styles = () =>
  screen.container
    .queryAll((node) => node.props.style !== undefined, { includeSelf: true })
    .map((node) => StyleSheet.flatten<ViewStyle>(node.props.style) ?? {});
const images = () => styles().filter(({ transform }) => Array.isArray(transform));
// How open the drawn flower is, from the size of its open image, itself a whole number of points.
function openNow(): number {
  const [open] = images();
  const { scale = NaN } = Object.assign({}, ...(open?.transform as object[])) as { scale?: number };
  return (scale * outerSize(1) - outerSize(0)) / (outerSize(1) - outerSize(0));
}

// The value reaches the views once the effects have run.
async function become(motion: Motion, rerender: (element: React.ReactElement) => unknown) {
  mockMotion = motion;
  await rerender(flower());
  await act(async () => undefined);
}

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  clock = createTickClock(0, 1_000, {
    ...nativeClockDeps,
    watchActivity: () => () => undefined,
  });
  mockMotion = 'moving';
  rhythm = 'square';
  stop.mockClear();
  timing = jest
    .spyOn(Animated, 'timing')
    .mockReturnValue({ start: jest.fn(), stop, reset: jest.fn() });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('opens and closes with the square rhythm, off the JavaScript thread, and rests between', async () => {
  await render(flower());
  expect(lastMove()).toMatchObject({ toValue: 1, duration: 4_000, useNativeDriver: true });
  await reach(3_900);
  expect(timing).toHaveBeenCalledTimes(1);
  // Held, open then closed: nothing moves.
  await reach(7_900);
  expect(timing).toHaveBeenCalledTimes(1);
  expect(openNow()).toBeCloseTo(1, 1);
  await reach(8_000);
  expect(timing).toHaveBeenCalledTimes(2);
  expect(lastMove()).toMatchObject({ toValue: 0, duration: 4_000, useNativeDriver: true });
  await reach(15_900);
  expect(timing).toHaveBeenCalledTimes(2);
  expect(openNow()).toBeCloseTo(0, 1);
  await reach(16_000);
  expect(timing).toHaveBeenCalledTimes(3);
  expect(lastMove()).toMatchObject({ toValue: 1, duration: 4_000 });
});

it('opens in two steps with the long exhale, the second one short', async () => {
  rhythm = 'long-exhale';
  await render(flower());
  const moves = [lastMove()];
  await reach(3_000);
  moves.push(lastMove());
  expect(openNow()).toBeCloseTo(0.8, 1);
  await reach(4_000);
  moves.push(lastMove());
  expect(moves).toMatchObject([
    { toValue: 0.8, duration: 3_000 },
    { toValue: 1, duration: 1_000 },
    { toValue: 0, duration: 6_000 },
  ]);
});

it('moves slowly at both ends of a phase', async () => {
  await render(flower());
  const curve = curveOf(lastMove());
  expect(curve(0)).toBeCloseTo(0);
  expect(curve(0.1)).toBeLessThan(0.05);
  expect(curve(0.5)).toBeCloseTo(0.5);
  expect(curve(0.9)).toBeGreaterThan(0.95);
  expect(curve(1)).toBeCloseTo(1);
});

it('stops when nobody sees it, and goes on from the time of the return, between two ticks', async () => {
  const { rerender } = await render(flower());
  const whole = curveOf(lastMove());
  await reach(1_500);
  await become('paused', rerender);
  expect(stop).toHaveBeenCalled();
  const before = timing.mock.calls.length;
  await reach(2_900);
  expect(timing).toHaveBeenCalledTimes(before);

  await become('moving', rerender);
  expect(openNow()).toBeCloseTo(whole(2_900 / 4_000), 1);
  expect(lastMove()).toMatchObject({ toValue: 1, duration: 1_100 });
  // Along the same curve, as if it had never stopped.
  const reached = whole(2_900 / 4_000);
  const rest = curveOf(lastMove());
  for (const time of [0, 0.3, 0.6, 1]) {
    const open = reached + (1 - reached) * rest(time);
    expect(open).toBeCloseTo(whole((2_900 + 1_100 * time) / 4_000));
  }
});

it('stays open with reduce motion on, while the text goes on', async () => {
  mockMotion = 'still';
  const { rerender } = await render(flower());
  await become('still', rerender);
  expect(openNow()).toBeCloseTo(1, 1);
  await reach(8_000);
  await reach(10_000);
  expect(openNow()).toBeCloseTo(1, 1);
  expect(timing.mock.calls.filter(([, { duration }]) => duration > 0)).toEqual([]);
  expect(screen.getByText('emergency.breathing.exhale')).toBeOnTheScreen();
  expect(screen.getByLabelText('emergency.breathing.guide')).toHaveAccessibilityValue({
    text: 'emergency.breathing.exhale',
  });
});

it('opens at once when reduce motion is turned on, and stays open', async () => {
  const { rerender } = await render(flower());
  await reach(9_000);
  await become('still', rerender);
  expect(openNow()).toBeCloseTo(1, 1);
  // The last movement to end is the one whose value stays.
  expect(lastMove()).toMatchObject({ toValue: 1, duration: 0, useNativeDriver: true });
  await reach(13_000);
  expect(openNow()).toBeCloseTo(1, 1);
});

it('shows no flower until it knows whether it may move, then starts closed', async () => {
  const hidden = () =>
    styles().filter(({ opacity, position }) => opacity === 0 && position === 'absolute').length;
  mockMotion = 'unknown';
  const { rerender } = await render(flower());
  expect(hidden()).toBe(1);
  await become('moving', rerender);
  expect(hidden()).toBe(0);
  expect(openNow()).toBeCloseTo(0, 1);
});

it('blends the closed image over the open one, both turned and resized alike', async () => {
  await render(flower());
  const value = timing.mock.lastCall?.[0] as Animated.Value;
  for (const open of [0, 0.5, 1]) {
    await act(async () => value.setValue(open));
    const [below, over] = images();
    expect(images()).toHaveLength(2);
    expect(below?.opacity ?? 1).toBe(1);
    expect(over?.opacity).toBeCloseTo(closedShare(open));
    const turn = (style?: ViewStyle) => (style?.transform as [{ rotate: string }])[0].rotate;
    expect(turn(below)).toBe(turn(over));
  }
});

it('closes from where it is when another breath starts, then opens with it', async () => {
  const { rerender } = await render(flower());
  await reach(5_000);
  const { calls } = timing.mock;
  const value = calls[0]?.[0] as Animated.Value;
  const place = jest.spyOn(value, 'setValue');
  const before = calls.length;

  rhythm = 'long-exhale';
  clock = createTickClock(0, 1_000, {
    ...nativeClockDeps,
    now: () => Date.now() - 5_000,
    watchActivity: () => () => undefined,
  });
  await rerender(flower());
  await act(async () => undefined);
  // Never put somewhere at once.
  expect(place).not.toHaveBeenCalled();
  const [opening, closing] = calls.slice(before).map(([, move]) => move as MoveConfig);
  expect(calls).toHaveLength(before + 2);
  // To where the new breath is 400 ms after its start.
  const { inOut } = curves;
  expect(closing).toMatchObject({ duration: 400, useNativeDriver: true });
  expect(closing?.toValue).toBeCloseTo(0.8 * inOut(400 / 3_000));
  expect(opening).toMatchObject({ toValue: 0.8, duration: 2_600, useNativeDriver: true });
  const start = Number(closing?.toValue);
  expect(start + (0.8 - start) * curveOf(opening as MoveConfig)(0.5)).toBeCloseTo(
    0.8 * inOut(1_700 / 3_000),
  );
  expect(screen.getByText('emergency.breathing.inhale')).toBeOnTheScreen();
});

it('draws its petals once, whatever the seconds in its heart', async () => {
  const drawn = () => screen.container.queryAll((node) => node.type === 'RNSVGUse');
  await render(flower());
  const before = drawn().map(({ props }) => props);
  expect(before.length).toBeGreaterThan(0);
  await reach(3_000);
  expect(screen.getByText('1', { includeHiddenElements: true })).toBeOnTheScreen();
  drawn().forEach(({ props }, index) => expect(props).toBe(before[index]));
});
