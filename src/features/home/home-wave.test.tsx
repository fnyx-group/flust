import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';

import { MS_PER_DAY } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import type { TickClock } from '@/features/clock/minute-clock';
import { HomeWave } from '@/features/home/home-wave';
import type { Motion } from '@/features/shared/use-motion';
import { WAVE_AWAKE_SECONDS } from '@/ui/wave-motion';
import { journeyOf } from '@test/arbitraries';
import { movingPath } from '@test/moving-path';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));
jest.mock('react-native-svg', () =>
  jest.requireActual<typeof import('@test/moving-path')>('@test/moving-path').svgWithMovingPath(),
);

const WIDTH = Dimensions.get('window').width;
const HEIGHT = 120;

const NOW = Date.UTC(2026, 11, 18, 12);
const clock: TickClock = { now: () => NOW, exactNow: () => NOW, subscribe: () => () => undefined };
const wave = (days = 9) => (
  <ClockContext value={clock}>
    <HomeWave journey={journeyOf(NOW - days * MS_PER_DAY)} unlockedRanks={[]} height={HEIGHT} />
  </ClockContext>
);

const pass = (seconds: number) => act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));

const styleOf = (node: { props: Record<string, unknown> } | undefined): ViewStyle =>
  StyleSheet.flatten(node?.props.style as ViewStyle) ?? {};
const linesOf = (drawn: string) => drawn.split('M').length - 1;

const TOUCHES = ['onTouchStart', 'onTouchMove', 'onTouchEnd', 'onTouchCancel'];
function sea() {
  const [view] = screen.container.queryAll((node) => TOUCHES.every((name) => name in node.props));
  if (view === undefined) throw new Error('The wave does not listen to touches.');
  return view;
}
const at = (locationX: number, locationY: number) => ({ nativeEvent: { locationX, locationY } });

beforeEach(() => {
  mockMotion = 'moving';
  jest.useFakeTimers({ now: NOW });
});
afterEach(async () => {
  await pass(0);
  jest.useRealTimers();
});

it('moves each line, then rests until a finger wakes it', async () => {
  await render(wave());
  const first = movingPath();
  await pass(3);
  expect(movingPath()).not.toBe(first);
  await pass(WAVE_AWAKE_SECONDS + 15);
  const resting = movingPath();
  await pass(600);
  expect(movingPath()).toBe(resting);
  await fireEvent(sea(), 'touchStart', at(WIDTH / 2, HEIGHT / 2));
  await fireEvent(sea(), 'touchEnd', at(WIDTH / 2, HEIGHT / 2));
  await pass(3);
  expect(movingPath()).not.toBe(resting);
});

it('parts its lines under a finger, and closes them when the scroll takes the touch', async () => {
  await render(wave());
  const closed = movingPath().length;
  await fireEvent(sea(), 'touchStart', at(100, 40));
  await fireEvent(sea(), 'touchMove', at(120, 50));
  await pass(0.5);
  // Bent lines have more points.
  expect(movingPath().length).toBeGreaterThan(2 * closed);
  await fireEvent(sea(), 'touchCancel', at(120, 50));
  await pass(4);
  expect(movingPath().length).toBeLessThan(1.5 * closed);
});

it('only listens to touches: the scroll, the taps and screen readers never meet it', async () => {
  await render(wave());
  const props = sea().props as Record<string, unknown>;
  expect(Object.keys(props).filter((name) => /Responder|onPress|onClick/.test(name))).toEqual([]);
  expect(props).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
  });
});

it('draws in the height home gives it, and never over the texts around it', async () => {
  await render(wave());
  expect(styleOf(sea()).height).toBe(HEIGHT);
  const [svg] = screen.container.queryAll((node) => node.type === 'RNSVGSvgView');
  expect(styleOf(svg)).toMatchObject({ width: WIDTH, height: HEIGHT });
  expect(sea().queryAll((node) => styleOf(node).top !== undefined)).toEqual([]);
});

it('draws whole numbers, even while the window has no width', async () => {
  const window = Dimensions.get('window');
  Dimensions.set({ window: { ...window, width: 0 } });
  await render(wave());
  expect(movingPath()).toMatch(/^M-?\d/);
  expect(movingPath()).not.toMatch(/NaN|Infinity/);
  await act(async () => Dimensions.set({ window }));
});

it('stops when nobody sees it, and leaves from there when it is back in view', async () => {
  const { rerender } = await render(wave());
  await pass(5);
  mockMotion = 'paused';
  await rerender(wave());
  await pass(0);
  const left = movingPath();
  await pass(60);
  expect(movingPath()).toBe(left);
  mockMotion = 'moving';
  await rerender(wave());
  await pass(3);
  expect(movingPath()).not.toBe(left);
});

it.each<Motion>(['still', 'unknown', 'paused'])('does not move while %s', async (motion) => {
  mockMotion = motion;
  await render(wave());
  const first = movingPath();
  await fireEvent(sea(), 'touchStart', at(100, 40));
  await pass(5);
  expect(movingPath()).toBe(first);
});

it('goes back to its first shape at once when reduce motion is turned on', async () => {
  const { rerender } = await render(wave());
  const still = movingPath();
  await pass(5);
  mockMotion = 'still';
  await rerender(wave());
  await pass(0);
  expect(movingPath()).toBe(still);
});

it('gets denser with the ranks, while it moves', async () => {
  const { rerender } = await render(wave(0));
  const few = linesOf(movingPath());
  await pass(1);
  await rerender(wave(400));
  await pass(1);
  expect(linesOf(movingPath())).toBeGreaterThan(few);
});
