import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { HeldWave } from '@/features/emergency/held-wave';
import type { Motion } from '@/features/shared/use-motion';
import { WAVE_AWAKE_SECONDS } from '@/ui/wave-motion';
import { movingPath } from '@test/moving-path';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));
jest.mock('react-native-svg', () =>
  jest.requireActual<typeof import('@test/moving-path')>('@test/moving-path').svgWithMovingPath(),
);

const pass = (seconds: number) => act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
const HIDDEN = { includeHiddenElements: true } as const;
const drawings = () => screen.container.queryAll((node) => node.type === 'RNSVGSvgView').length;

async function open(height = 340) {
  const view = await render(<HeldWave />);
  const [room] = screen.container.queryAll((node) => typeof node.props.onLayout === 'function');
  if (room === undefined) throw new Error('The wave does not measure its room.');
  await fireEvent(room, 'layout', { nativeEvent: { layout: { height } } });
  return view;
}

// How far the lines go from being level, in the units of the drawing.
function slope(): number {
  const lines = movingPath().split('M').slice(1);
  return Math.max(
    ...lines.map((line) => {
      const heights = (line.match(/-?\d+/g) ?? [])
        .map(Number)
        .filter((_, index) => index % 2 === 1);
      return Math.max(...heights) - Math.min(...heights);
    }),
  );
}

beforeEach(() => {
  mockMotion = 'moving';
  jest.useFakeTimers();
});
afterEach(async () => {
  await pass(0);
  jest.useRealTimers();
});

it('arrives agitated, and calms down into nearly level lines in about 6.5 seconds', async () => {
  await open();
  await pass(0.1);
  const agitated = slope();
  await pass(3);
  const between = slope();
  await pass(4);
  const calm = slope();
  expect(between).toBeLessThan(agitated);
  expect(calm).toBeLessThan(agitated / 5);
});

it('drifts for a while, then rests', async () => {
  await open();
  await pass(10);
  const drifting = movingPath();
  await pass(5);
  expect(movingPath()).not.toBe(drifting);
  await pass(WAVE_AWAKE_SECONDS);
  const resting = movingPath();
  await pass(60);
  expect(movingPath()).toBe(resting);
});

it('shows the calm lines at once with reduce motion on, and never moves', async () => {
  mockMotion = 'still';
  await open();
  const still = movingPath();
  const calm = slope();
  await pass(10);
  expect(movingPath()).toBe(still);

  mockMotion = 'moving';
  await screen.unmount();
  await open();
  await pass(7);
  expect(Math.abs(slope() - calm)).toBeLessThan(100);
});

it('does not move under the lock or in the background', async () => {
  const { rerender } = await open();
  await pass(2);
  mockMotion = 'paused';
  await rerender(<HeldWave />);
  await pass(0);
  const left = movingPath();
  await pass(30);
  expect(movingPath()).toBe(left);
});

it('draws nothing before it knows whether it may move, nor without room', async () => {
  mockMotion = 'unknown';
  await open();
  expect(drawings()).toBe(0);
  mockMotion = 'moving';
  await screen.unmount();
  await open(80);
  expect(drawings()).toBe(0);
});

it('is hidden from screen readers and lets every touch through', async () => {
  await open();
  const hidden = screen.container.queryAll(
    (node) =>
      node.props.accessibilityElementsHidden === true && node.props.pointerEvents === 'none',
  );
  expect(hidden.length).toBeGreaterThan(0);
  expect(screen.queryAllByRole('image', HIDDEN)).toEqual([]);
});
