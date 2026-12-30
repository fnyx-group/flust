import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';

import { HomeWave } from '@/features/home/home-wave';
import type { Motion } from '@/features/shared/use-motion';
import { WAVE_AWAKE_SECONDS } from '@/ui/wave-life';
import { WAVE_WIDTH } from '@/ui/wave-path';
import { heightAt, veilsOf } from '@test/drawn-veils';
import { movingVeils } from '@test/moving-veils';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));
jest.mock('react-native-svg', () =>
  jest
    .requireActual<typeof import('@test/moving-veils')>('@test/moving-veils')
    .svgWithMovingVeils(),
);

const WIDTH = Dimensions.get('window').width;
const HEIGHT = 120;

const wave = () => <HomeWave height={HEIGHT} />;

const pass = (seconds: number) => act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));

const styleOf = (node: { props: Record<string, unknown> } | undefined): ViewStyle =>
  StyleSheet.flatten(node?.props.style as ViewStyle) ?? {};

const TOUCHES = ['onTouchStart', 'onTouchMove', 'onTouchEnd', 'onTouchCancel'];
function sea() {
  const [view] = screen.container.queryAll((node) => TOUCHES.every((name) => name in node.props));
  if (view === undefined) throw new Error('The wave does not listen to touches.');
  return view;
}
// A finger on the wave, whose top left corner is the one of the screen.
const at = (x: number, y: number, timestamp = 0, touches: readonly object[] = [{}]) => ({
  nativeEvent: { locationX: x, locationY: y, pageX: x, pageY: y, timestamp, touches },
});
// The finger that has just left is not on the screen any more.
const left = (x: number, y: number, timestamp: number) => at(x, y, timestamp, []);
async function tap(x: number, y: number) {
  await fireEvent(sea(), 'touchStart', at(x, y));
  await fireEvent(sea(), 'touchEnd', left(x, y, 80));
}

beforeEach(() => {
  mockMotion = 'moving';
  jest.useFakeTimers();
});
afterEach(async () => {
  await pass(0);
  jest.useRealTimers();
});

it('moves, then rests until a tap wakes it', async () => {
  await render(wave());
  const first = movingVeils();
  await pass(3);
  expect(movingVeils()).not.toEqual(first);
  await pass(WAVE_AWAKE_SECONDS + 15);
  const resting = movingVeils();
  await pass(600);
  expect(movingVeils()).toEqual(resting);
  await tap(WIDTH / 2, HEIGHT / 2);
  await pass(3);
  expect(movingVeils()).not.toEqual(resting);
});

// How far the edges are from their usual place, where the wave is tapped and far from there.
async function moved(touch: () => Promise<unknown>) {
  const { unmount } = await render(wave());
  await pass(2);
  await pass(0.2);
  const usual = veilsOf(movingVeils());
  await unmount();
  await render(wave());
  await pass(2);
  await touch();
  await pass(0.2);
  const now = veilsOf(movingVeils());
  return (x: number) =>
    Math.max(
      ...now.flatMap(({ upper, lower }, veil) => [
        Math.abs(heightAt(upper, x) - heightAt(usual[veil]?.upper ?? [], x)),
        Math.abs(heightAt(lower, x) - heightAt(usual[veil]?.lower ?? [], x)),
      ]),
    );
}
// In points of the drawing, as wide as the boards.
const TAPPED = 100;
const onScreen = (TAPPED * WIDTH) / WAVE_WIDTH;

it('parts its veils where it is tapped', async () => {
  const by = await moved(() => tap(onScreen, HEIGHT / 2));
  expect(by(TAPPED)).toBeGreaterThan(5);
  expect(by(WAVE_WIDTH - 20)).toBeLessThan(2);
});

// Every edge goes away from the finger: a place counted from the wrong height would send them the other
// way.
it.each([
  ['down under a tap near the top', 3, 1],
  ['up over a tap near the bottom', HEIGHT - 3, -1],
])('sends its veils %s', async (_, y, way) => {
  const edges = () =>
    veilsOf(movingVeils()).flatMap(({ upper, lower }) => [
      heightAt(upper, TAPPED),
      heightAt(lower, TAPPED),
    ]);
  const after = async (touch: () => Promise<unknown>) => {
    const { unmount } = await render(wave());
    await pass(2);
    await touch();
    await pass(0.15);
    const now = edges();
    await unmount();
    return now;
  };
  const usual = await after(async () => undefined);
  const now = await after(() => tap(onScreen, y));
  const away = now.map((height, edge) => way * (height - (usual[edge] ?? NaN)));
  expect(Math.min(...away)).toBeGreaterThan(0);
  expect(Math.max(...away)).toBeGreaterThan(5);
});

it('does nothing under a finger that holds, drags or scrolls', async () => {
  const by = await moved(async () => {
    await fireEvent(sea(), 'touchStart', at(onScreen, 40));
    await fireEvent(sea(), 'touchEnd', left(onScreen, 40, 600));
    await fireEvent(sea(), 'touchStart', at(onScreen, 40, 700));
    await fireEvent(sea(), 'touchMove', at(onScreen, 80, 750));
    await fireEvent(sea(), 'touchEnd', left(onScreen, 90, 800));
    await fireEvent(sea(), 'touchStart', at(onScreen, 40, 900));
    await fireEvent(sea(), 'touchCancel', left(onScreen, 45, 950));
  });
  expect(by(TAPPED)).toBeLessThan(0.2);
});

it('only listens to touches: the scroll, the taps and screen readers never meet it', async () => {
  await render(wave());
  const props = sea().props as Record<string, unknown>;
  expect(Object.keys(props).filter((name) => /Responder|onPress|onClick/.test(name))).toEqual([]);
  expect(props).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
    // The places of the touches are then the ones in the wave, not in a view of its drawing.
    pointerEvents: 'box-only',
  });
});

it('draws in the height home gives it, and never over the texts around it', async () => {
  await render(wave());
  expect(styleOf(sea()).height).toBe(HEIGHT);
  const [svg] = screen.container.queryAll((node) => node.type === 'RNSVGSvgView');
  // Two points past each side of the screen.
  expect(styleOf(svg)).toMatchObject({ width: WIDTH + 4, height: HEIGHT });
  expect(sea().queryAll((node) => styleOf(node).top !== undefined)).toEqual([]);
});

it('draws whole numbers, even while the window has no width', async () => {
  const window = Dimensions.get('window');
  Dimensions.set({ window: { ...window, width: 0 } });
  await render(wave());
  for (const path of movingVeils()) {
    expect(path).toMatch(/^M-?\d/);
    expect(path).not.toMatch(/NaN|Infinity/);
  }
  await act(async () => Dimensions.set({ window }));
});

it('stops when nobody sees it, and leaves from there when it is back in view', async () => {
  const { rerender } = await render(wave());
  await pass(5);
  mockMotion = 'paused';
  await rerender(wave());
  await pass(0);
  const stopped = movingVeils();
  await pass(60);
  expect(movingVeils()).toEqual(stopped);
  mockMotion = 'moving';
  await rerender(wave());
  await pass(3);
  expect(movingVeils()).not.toEqual(stopped);
});

it.each<Motion>(['still', 'unknown', 'paused'])('does not move while %s', async (motion) => {
  mockMotion = motion;
  await render(wave());
  const first = movingVeils();
  await tap(100, 40);
  await pass(5);
  expect(movingVeils()).toEqual(first);
});

it('goes back to its first shape at once when reduce motion is turned on', async () => {
  const { rerender } = await render(wave());
  const still = movingVeils();
  await pass(5);
  mockMotion = 'still';
  await rerender(wave());
  await pass(0);
  expect(movingVeils()).toEqual(still);
});
