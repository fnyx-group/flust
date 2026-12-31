import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { LEAST_WAVE, ReadWave } from '@/features/reads/read-wave';
import type { Motion } from '@/features/shared/use-motion';
import { WAVE_AWAKE_SECONDS } from '@/ui/wave-life';
import { movingVeils } from '@test/moving-veils';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));
jest.mock('react-native-svg', () =>
  jest
    .requireActual<typeof import('@test/moving-veils')>('@test/moving-veils')
    .svgWithMovingVeils(),
);

const pass = (seconds: number) => act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
const place = () => screen.getByTestId('read-wave-passes', { includeHiddenElements: true });
const leave = (height: number, width = 390) =>
  fireEvent(place(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
const drawings = () => screen.container.queryAll((node) => node.type === 'RNSVGSvgView');
const sizes = () => drawings().map(({ props }) => StyleSheet.flatten(props.style as ViewStyle));
const heights = () => sizes().map((size) => size?.height);

async function show(inView = true) {
  const shown = await render(<ReadWave name="passes" inView={inView} />);
  await leave(200);
  return shown;
}

beforeEach(() => {
  mockMotion = 'moving';
  jest.useFakeTimers();
});
afterEach(async () => {
  await pass(0);
  jest.useRealTimers();
});

it('moves while its text is in view, then rests', async () => {
  await show();
  const first = movingVeils();
  await pass(3);
  expect(movingVeils()).not.toEqual(first);
  await pass(WAVE_AWAKE_SECONDS + 15);
  const resting = movingVeils();
  await pass(600);
  expect(movingVeils()).toEqual(resting);
});

it('waits for its text, moves, and stops where it is once another one is in view', async () => {
  const { rerender } = await show(false);
  const first = movingVeils();
  await pass(5);
  expect(movingVeils()).toEqual(first);
  await rerender(<ReadWave name="passes" inView />);
  await pass(5);
  expect(movingVeils()).not.toEqual(first);
  await rerender(<ReadWave name="passes" inView={false} />);
  const left = movingVeils();
  await pass(5);
  expect(movingVeils()).toEqual(left);
});

it.each<Motion>(['still', 'paused'])('does not move while %s', async (motion) => {
  mockMotion = motion;
  await show();
  const first = movingVeils();
  await pass(5);
  expect(movingVeils()).toEqual(first);
});

it('is not drawn until it is known whether it may move', async () => {
  mockMotion = 'unknown';
  await show();
  expect(drawings()).toEqual([]);
});

it('takes the height that the text leaves, up to its own', async () => {
  await show();
  expect(heights()).toEqual([200]);
  await leave(500);
  expect(heights()).toEqual([236]);
  expect(place()).toHaveStyle({ minHeight: LEAST_WAVE });
});

it('is as wide as its page, a little past both sides', async () => {
  await show();
  const [wide] = sizes();
  await leave(200, 330);
  const [narrow] = sizes();
  expect(Number(wide?.width) - Number(narrow?.width)).toBe(60);
});

it('is hidden from screen readers and takes no touch', async () => {
  await show();
  expect(place().props).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
    pointerEvents: 'none',
  });
});
