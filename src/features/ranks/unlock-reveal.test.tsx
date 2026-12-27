import { act, render, screen } from '@testing-library/react-native';
import { Animated, StyleSheet, Text, type ViewStyle } from 'react-native';

import { RANKS } from '@/domain/ranks';
import { Appearing, UnlockReveal, useOpening } from '@/features/ranks/unlock-reveal';
import type { Motion } from '@/features/shared/use-motion';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));

const [rank] = RANKS;

function Reveal() {
  const opening = useOpening();
  return (
    <>
      <UnlockReveal rank={rank} seal opening={opening} />
      <Appearing opening={opening} text="name" label="Source" header>
        <Text>Name</Text>
      </Appearing>
    </>
  );
}

const start = jest.fn();
const stop = jest.fn();
let timing: jest.SpyInstance;
const lastMove = () => timing.mock.lastCall as [Animated.Value, Animated.TimingAnimationConfig];
const reach = (share: number) => act(async () => lastMove()[0].setValue(share));

const styles = () =>
  screen.container
    .queryAll((node) => node.props.style !== undefined)
    .map((node) => StyleSheet.flatten<ViewStyle>(node.props.style) ?? {});
const opacities = () =>
  styles().flatMap(({ opacity }) => (typeof opacity === 'number' ? [opacity] : []));
const isOpen = () => {
  const moved = styles().flatMap(({ transform }) =>
    Array.isArray(transform) ? [JSON.stringify(transform)] : [],
  );
  return (
    moved.length === 8 &&
    moved.every((transform) => transform === '[{"rotate":"0deg"},{"scale":1}]') &&
    opacities().every((opacity) => opacity === 1)
  );
};

async function become(motion: Motion, rerender: (element: React.ReactElement) => unknown) {
  mockMotion = motion;
  await rerender(<Reveal />);
  // The value reaches the views once the effects have run.
  await act(async () => undefined);
}

beforeEach(() => {
  mockMotion = 'moving';
  start.mockClear();
  stop.mockClear();
  timing = jest.spyOn(Animated, 'timing').mockReturnValue({ start, stop, reset: jest.fn() });
});
afterEach(() => jest.restoreAllMocks());

it('opens once, off the JavaScript thread, and ends open', async () => {
  await render(<Reveal />);
  expect(start).toHaveBeenCalledTimes(1);
  expect(lastMove()[1]).toMatchObject({ toValue: 1, duration: 1_500, useNativeDriver: true });
  expect(isOpen()).toBe(false);
  expect(Math.max(...opacities())).toBe(0);
  await reach(1);
  expect(isOpen()).toBe(true);
});

it('waits for the screen to slide in, then shows the petals before the texts', async () => {
  await render(<Reveal />);
  await reach(0.2);
  expect(Math.max(...opacities())).toBe(0);
  await reach(0.45);
  const [petals = 0] = opacities();
  expect(petals).toBeGreaterThan(0.9);
  expect(opacities().at(-1)).toBe(0);
});

it.each<Motion>(['paused', 'still'])(
  'ends open when it becomes %s, and never plays again',
  async (motion) => {
    const { rerender } = await render(<Reveal />);
    await reach(0.4);
    await become(motion, rerender);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(true);
    // The last movement to end is the one whose value stays.
    expect(lastMove()[1]).toMatchObject({ toValue: 1, duration: 0, useNativeDriver: true });
    await become('moving', rerender);
    expect(lastMove()[1]).toMatchObject({ duration: 0 });
    expect(isOpen()).toBe(true);
  },
);

it('shows everything at once with reduce motion on, and nothing until that is known', async () => {
  mockMotion = 'unknown';
  const { rerender } = await render(<Reveal />);
  expect(isOpen()).toBe(false);
  await become('still', rerender);
  expect(isOpen()).toBe(true);
  expect(start).not.toHaveBeenCalled();
});

it('hides the petals and the seal from screen readers', async () => {
  await render(<Reveal />);
  const petals = screen.container.queryAll((node) => node.type === 'RNSVGPath');
  expect(petals.length).toBeGreaterThanOrEqual(8);
  const seal = screen.getByTestId('seal-mark', { includeHiddenElements: true });
  for (const drawing of [...petals, seal]) {
    const hosts = [];
    for (let host = drawing.parent; host !== null; host = host.parent) hosts.push(host.props);
    expect(hosts).toContainEqual(
      expect.objectContaining({
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      }),
    );
  }
});

it('speaks from the first frame, in views that are never transparent', async () => {
  await render(<Reveal />);
  let host = screen.getAllByRole('header', { name: 'Source' })[0] ?? null;
  expect(host).not.toBeNull();
  while (host !== null) {
    expect(StyleSheet.flatten<ViewStyle>(host.props.style)?.opacity ?? 1).toBe(1);
    host = host.parent;
  }
});
