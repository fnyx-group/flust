import { act, renderHook } from '@testing-library/react-native';

import { useLivingWave } from '@/features/shared/use-living-wave';
import type { Motion } from '@/features/shared/use-motion';
import { WAVE_AWAKE_SECONDS } from '@/ui/wave-life';

// Reanimated itself runs here, with its frames on the timers of the tests.

const pass = (seconds: number) => act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));

async function living(first: Motion, options?: Parameters<typeof useLivingWave>[1]) {
  let motion = first;
  const { result, rerender, unmount } = await renderHook(() => useLivingWave(motion, options));
  let drawings = 0;
  const { wave } = result.current;
  wave.addListener(1, () => {
    drawings += 1;
  });
  return {
    become: async (next: Motion) => {
      motion = next;
      await rerender(undefined);
      await pass(0);
    },
    // How many times it is drawn again in so many seconds.
    drawnIn: async (seconds: number) => {
      const before = drawings;
      await pass(seconds);
      return drawings - before;
    },
    moved: () => wave.get().moved,
    pace: () => wave.get().pace,
    taps: () => wave.get().taps.length,
    tap: () => act(async () => result.current.tap({ x: 100, y: 0 })),
    unmount,
  };
}

beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  // The frames that the end of the last test cancels are still to be told.
  await pass(0);
  jest.useRealTimers();
});

it('is drawn about 30 times a second, not on each frame', async () => {
  const wave = await living('moving');
  const drawn = await wave.drawnIn(10);
  expect(drawn).toBeGreaterThan(200);
  expect(drawn).toBeLessThan(350);
  expect(wave.moved()).toBeGreaterThan(7);
});

it('rests after a while alone, and draws nothing more', async () => {
  const wave = await living('moving');
  await pass(WAVE_AWAKE_SECONDS);
  expect(await wave.drawnIn(1)).toBeGreaterThan(20);
  await pass(15);
  const at = wave.moved();
  expect(await wave.drawnIn(600)).toBe(0);
  expect(wave.moved()).toBe(at);
});

it('goes on for a while more from the last tap, and wakes at a new one', async () => {
  const wave = await living('moving');
  await pass(WAVE_AWAKE_SECONDS - 5);
  await wave.tap();
  await pass(1);
  expect(wave.taps()).toBe(1);
  await pass(WAVE_AWAKE_SECONDS - 5);
  expect(wave.taps()).toBe(0);
  expect(await wave.drawnIn(1)).toBeGreaterThan(20);

  await pass(30);
  expect(await wave.drawnIn(5)).toBe(0);
  await wave.tap();
  expect(await wave.drawnIn(5)).toBeGreaterThan(100);
});

it('counts every tap that comes between two drawings', async () => {
  const wave = await living('moving');
  await pass(1);
  await wave.tap();
  await wave.tap();
  await wave.tap();
  await pass(0.1);
  expect(wave.taps()).toBe(3);
});

it('goes faster after a tap, drawn twice as often for a moment', async () => {
  const wave = await living('moving');
  await pass(10);
  const from = wave.moved();
  await pass(0.5);
  const usual = wave.moved() - from;
  await wave.tap();
  const tapped = wave.moved();
  expect(await wave.drawnIn(1)).toBeGreaterThan(50);
  expect(wave.moved() - tapped).toBeGreaterThan(3 * usual);
  await pass(2);
  expect(await wave.drawnIn(1)).toBeLessThan(40);
});

it('draws nothing while paused, and leaves from there for as long as the first time', async () => {
  const wave = await living('moving');
  await pass(WAVE_AWAKE_SECONDS - 10);
  await wave.tap();
  await wave.become('paused');
  const at = wave.moved();
  expect(await wave.drawnIn(600)).toBe(0);
  // Out of sight, a tap wakes nothing.
  await wave.tap();
  expect(await wave.drawnIn(5)).toBe(0);

  await wave.become('moving');
  await pass(0.1);
  expect(wave.moved() - at).toBeLessThan(0.1);
  await pass(WAVE_AWAKE_SECONDS - 5);
  expect(wave.taps()).toBe(0);
  expect(await wave.drawnIn(1)).toBeGreaterThan(20);
});

it('forgets a tap that no drawing has answered when it goes out of sight', async () => {
  const wave = await living('moving');
  await pass(1);
  await wave.tap();
  await wave.become('paused');
  await wave.become('moving');
  await pass(0.2);
  expect(wave.taps()).toBe(0);
});

it('wakes at a return once it rests', async () => {
  const wave = await living('moving');
  await pass(WAVE_AWAKE_SECONDS + 30);
  expect(await wave.drawnIn(5)).toBe(0);
  await wave.become('paused');
  await wave.become('moving');
  expect(await wave.drawnIn(5)).toBeGreaterThan(100);
});

it.each<Motion>(['still', 'unknown', 'paused'])('never moves while %s', async (motion) => {
  const wave = await living(motion);
  await wave.tap();
  expect(await wave.drawnIn(60)).toBe(0);
  expect(wave.moved()).toBe(0);
});

it('shows its still shape at once when reduce motion is turned on, and draws nothing', async () => {
  const wave = await living('moving', { stillAt: 7 });
  await wave.tap();
  await pass(2);
  await wave.become('still');
  expect(wave.moved()).toBe(7);
  expect(wave.taps()).toBe(0);
  expect(wave.pace()).toBe(0);
  expect(await wave.drawnIn(60)).toBe(0);
});

it('moves once reduce motion is turned off', async () => {
  const wave = await living('still');
  await wave.become('moving');
  expect(await wave.drawnIn(5)).toBeGreaterThan(100);
});

it('is drawn twice as often while its lines go fast', async () => {
  const wave = await living('moving', { arrivesMoving: true, fastUntil: 4 });
  expect(await wave.drawnIn(3)).toBeGreaterThan(150);
  await pass(2);
  expect(await wave.drawnIn(3)).toBeLessThan(110);
});

it('draws nothing once it is gone', async () => {
  const wave = await living('moving');
  await pass(1);
  await wave.unmount();
  expect(await wave.drawnIn(5)).toBe(0);
});
