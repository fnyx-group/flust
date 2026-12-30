import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { LockWave } from '@/features/lock/lock-wave';
import type { Motion } from '@/features/shared/use-motion';
import { WAVE_AWAKE_SECONDS } from '@/ui/wave-motion';
import { movingPath } from '@test/moving-path';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useLockMotion: () => mockMotion }));
jest.mock('react-native-svg', () =>
  jest.requireActual<typeof import('@test/moving-path')>('@test/moving-path').svgWithMovingPath(),
);

const pass = (seconds: number) => act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
const place = () => screen.getByTestId('lock-wave', { includeHiddenElements: true });
const leave = (height: number) =>
  fireEvent(place(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height } } });
const drawings = () => screen.container.queryAll((node) => node.type === 'RNSVGSvgView');
const heightOf = (node: { props: Record<string, unknown> } | undefined) =>
  (StyleSheet.flatten(node?.props.style as ViewStyle) ?? {}).height;

async function show(wave = <LockWave />, height = 300) {
  const shown = await render(wave);
  await leave(height);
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

it('moves slowly, then rests', async () => {
  await show();
  const first = movingPath();
  await pass(3);
  expect(movingPath()).not.toBe(first);
  await pass(WAVE_AWAKE_SECONDS + 15);
  const resting = movingPath();
  await pass(600);
  expect(movingPath()).toBe(resting);
});

it.each<Motion>(['still', 'unknown', 'paused'])('does not move while %s', async (motion) => {
  mockMotion = motion;
  await show();
  const first = movingPath();
  await pass(5);
  expect(movingPath()).toBe(first);
});

it('takes the height that is left, and goes away when it is too low', async () => {
  await show();
  expect(heightOf(drawings()[0])).toBe(280);
  await leave(150);
  expect(heightOf(drawings()[0])).toBe(134);
  for (const height of [111, 0]) {
    await leave(height);
    expect(drawings()).toEqual([]);
  }
  // Its room never pushes anything.
  expect(StyleSheet.flatten(place().props.style as ViewStyle)).toMatchObject({
    flexBasis: 0,
    flexShrink: 1,
  });
});

it('is hidden from screen readers and takes no touch', async () => {
  await show();
  expect(place().props).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
    pointerEvents: 'none',
  });
});

describe('on the cover', () => {
  it('is still, and comes after the first drawing of the cover', async () => {
    await show();
    await screen.unmount();
    await render(<LockWave covered />);
    expect(drawings()).toEqual([]);
    await leave(300);
    const first = movingPath();
    await pass(5);
    expect(movingPath()).toBe(first);
  });

  it('gives way to a lock screen that has it from its first drawing, in the same shape', async () => {
    await show(<LockWave covered />, 200);
    const covered = { path: movingPath(), height: heightOf(drawings()[0]) };
    await screen.unmount();
    await render(<LockWave />);
    expect({ path: movingPath(), height: heightOf(drawings()[0]) }).toEqual(covered);
  });
});
