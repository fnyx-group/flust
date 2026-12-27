import { act, render, screen } from '@testing-library/react-native';
import { Animated } from 'react-native';

import { ClockContext } from '@/features/clock/clock-context';
import { createTickClock, type TickClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { BreathingFlower } from '@/features/emergency/breathing-flower';
import type { Motion } from '@/features/shared/use-motion';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));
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
