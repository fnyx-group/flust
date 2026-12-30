import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';

import { LockWave } from '@/features/lock/lock-wave';
import type { Motion } from '@/features/shared/use-motion';
import { sheetFor, wavePaths } from '@/ui/wave';
import { WAVE_AWAKE_SECONDS } from '@/ui/wave-life';
import { HOME_SHARES } from '@/ui/wave-motion';
import { veilsOf } from '@test/drawn-veils';
import { movingVeils } from '@test/moving-veils';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useLockMotion: () => mockMotion }));
jest.mock('react-native-svg', () =>
  jest
    .requireActual<typeof import('@test/moving-veils')>('@test/moving-veils')
    .svgWithMovingVeils(),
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
  const first = movingVeils();
  await pass(3);
  expect(movingVeils()).not.toEqual(first);
  await pass(WAVE_AWAKE_SECONDS + 15);
  const resting = movingVeils();
  await pass(600);
  expect(movingVeils()).toEqual(resting);
});

it('is the wave of home, at 60 percent of its speed', async () => {
  await show();
  await pass(20);
  const now = veilsOf(movingVeils());
  const sheet = sheetFor({ width: Dimensions.get('window').width, height: 280 }, [HOME_SHARES]);
  // How far it is from the wave of home at some moment.
  const off = (time: number) => {
    const home = veilsOf(wavePaths(sheet, { ...HOME_SHARES, time }, []));
    return Math.max(
      ...home.flatMap(({ upper }, veil) =>
        upper.map(({ y }, dot) => Math.abs(y - (now[veil]?.upper[dot]?.y ?? NaN))),
      ),
    );
  };
  const moments = Array.from({ length: 400 }, (_, step) => step / 20);
  const found = moments.reduce((best, time) => (off(time) < off(best) ? time : best));
  expect(off(found)).toBeLessThan(1);
  // It leaves from the shape of home at 3.7 seconds, and from rest, which makes it a second and a half
  // late.
  expect(Math.abs(found - (3.7 + 0.6 * 18.5))).toBeLessThan(0.3);
});

it.each<Motion>(['still', 'unknown', 'paused'])('does not move while %s', async (motion) => {
  mockMotion = motion;
  await show();
  const first = movingVeils();
  await pass(5);
  expect(movingVeils()).toEqual(first);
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
    const first = movingVeils();
    await pass(5);
    expect(movingVeils()).toEqual(first);
  });

  it('gives way to a lock screen that has it from its first drawing, in the same shape', async () => {
    await show(<LockWave covered />, 200);
    const covered = { path: movingVeils(), height: heightOf(drawings()[0]) };
    await screen.unmount();
    await render(<LockWave />);
    expect({ path: movingVeils(), height: heightOf(drawings()[0]) }).toEqual(covered);
  });
});
