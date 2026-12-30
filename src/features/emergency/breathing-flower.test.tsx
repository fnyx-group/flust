import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { ClockContext } from '@/features/clock/clock-context';
import { createTickClock, type TickClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { petalPath } from '@/features/emergency/breathing-drawing';
import { BreathingFlower } from '@/features/emergency/breathing-flower';
import type { Motion } from '@/features/shared/use-motion';
import { movingPath } from '@test/moving-path';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({
  useMotion: () => mockMotion,
  useInView: () => mockMotion !== 'paused',
}));
jest.mock('react-native-svg', () =>
  jest.requireActual<typeof import('@test/moving-path')>('@test/moving-path').svgWithMovingPath(),
);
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

async function become(motion: Motion, rerender: (element: React.ReactElement) => unknown) {
  mockMotion = motion;
  await rerender(flower());
  await reach(Date.now());
}
// The path changes after the frame that asks for it.
const NEXT = 60;

const radiusOf = (path: string) => {
  const [x = 0, y = 0] = (/M(-?\d+) (-?\d+)[^M]*$/.exec(path) ?? []).slice(1).map(Number);
  return Math.hypot(x, y);
};
const [CLOSED, OPEN] = [radiusOf(petalPath(0)), radiusOf(petalPath(1))];
// How open the drawn flower is, from the size of its last line.
const openNow = () => (radiusOf(movingPath()) - CLOSED) / (OPEN - CLOSED);

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  clock = createTickClock(0, 1_000, {
    ...nativeClockDeps,
    watchActivity: () => () => undefined,
  });
  mockMotion = 'moving';
});
afterEach(async () => {
  await reach(Date.now());
  jest.useRealTimers();
});

it('opens for 4 seconds, stays open for 4 and closes for 6, slowly at both ends', async () => {
  await render(flower());
  expect(movingPath()).toBe(petalPath(0));
  for (const [ms, open] of [
    [400, 0.02],
    [2_000, 0.5],
    [3_600, 0.98],
    [4_000 + NEXT, 1],
    [7_900, 1],
    [8_600, 0.98],
    [11_000, 0.5],
    [13_400, 0.02],
    [14_000, 0],
    [16_000, 0.5],
  ] as const) {
    await reach(ms);
    expect(Math.abs(openNow() - open)).toBeLessThan(0.04);
  }
});

it('draws nothing on the hold', async () => {
  await render(flower());
  await reach(4_000 + NEXT);
  const held = movingPath();
  expect(held).toBe(petalPath(1));
  await reach(7_950);
  expect(movingPath()).toBe(held);
});

it('stops when nobody sees it, and goes on from the time of the text', async () => {
  const { rerender } = await render(flower());
  await reach(1_000);
  await become('paused', rerender);
  const left = movingPath();
  await reach(10_900);
  expect(movingPath()).toBe(left);

  await become('moving', rerender);
  await reach(11_000);
  expect(Math.abs(openNow() - 0.5)).toBeLessThan(0.04);
});

it('takes the time of the return, between two ticks', async () => {
  const { rerender } = await render(flower());
  await reach(1_500);
  await become('paused', rerender);
  await reach(2_900);
  await become('moving', rerender);
  await reach(2_900 + NEXT);
  const expected = (1 - Math.cos((Math.PI * (2_900 + NEXT)) / 4_000)) / 2;
  expect(Math.abs(openNow() - expected)).toBeLessThan(0.04);
  await reach(4_000 + NEXT);
  expect(movingPath()).toBe(petalPath(1));
});

it('never moves with reduce motion on, while the text goes on', async () => {
  mockMotion = 'still';
  await render(flower());
  expect(movingPath()).toBe(petalPath(1));
  await reach(8_000);
  await reach(11_000);
  expect(movingPath()).toBe(petalPath(1));
  expect(screen.getByText('emergency.breathing.exhale')).toBeOnTheScreen();
  expect(screen.getByLabelText('emergency.breathing.guide')).toHaveAccessibilityValue({
    text: 'emergency.breathing.exhale',
  });
});

it('opens at once when reduce motion is turned on, and stays open', async () => {
  const { rerender } = await render(flower());
  await reach(9_000);
  await become('still', rerender);
  expect(movingPath()).toBe(petalPath(1));
  await reach(13_000);
  expect(movingPath()).toBe(petalPath(1));
});

it('shows no flower until it knows whether it may move, then starts closed', async () => {
  const hidden = () =>
    screen.container.queryAll(
      (node) => StyleSheet.flatten<ViewStyle>(node.props.style)?.opacity === 0,
    ).length;
  mockMotion = 'unknown';
  const { rerender } = await render(flower());
  expect(hidden()).toBe(1);
  await become('moving', rerender);
  expect(hidden()).toBe(0);
  expect(openNow()).toBeLessThan(0.02);
});
