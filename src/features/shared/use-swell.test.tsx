import { act, renderHook } from '@testing-library/react-native';

import type { Motion } from '@/features/shared/use-motion';
import { useSwell } from '@/features/shared/use-swell';

// Animated itself runs here, up to what it hands to the native side of Android, which gets the
// operations in batches. An operation that waits for another one to leave never shows in them.
const mockSent: unknown[] = [];
jest.mock('react-native/Libraries/Animated/NativeAnimatedModule', () => {
  const { Platform } = jest.requireActual<typeof import('react-native')>('react-native');
  // Before Animated is loaded.
  Platform.OS = 'android';
  return {
    __esModule: true,
    default: {
      queueAndExecuteBatchedOperations: (operations: unknown[]) => mockSent.push(...operations),
      addListener: () => undefined,
      removeListeners: () => undefined,
    },
  };
});

let mockMotion: Motion;
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));

type Move = { type: 'frames'; toValue: number };
const isMove = (operation: unknown): operation is Move =>
  (operation as Partial<Move> | null)?.type === 'frames';
// Where the movements started since the last call go.
const started = () =>
  mockSent
    .splice(0)
    .filter(isMove)
    .map(({ toValue }) => toValue);

const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  mockMotion = 'moving';
  jest.useFakeTimers();
  started();
});
afterEach(() => jest.useRealTimers());

async function swell(count?: number) {
  const { rerender, unmount } = await renderHook(() => useSwell(count));
  const become = async (motion: Motion) => {
    mockMotion = motion;
    await rerender(undefined);
  };
  return { become, unmount };
}

it('moves again at each return, to a whole number of turns about two further', async () => {
  const { become } = await swell();
  expect(started()).toEqual([2]);
  // Almost one turn, then most of the second.
  for (const [seen, next] of [
    [16_000, 3],
    [14_000, 4],
    [60_000, 6],
  ] as const) {
    await pass(seen);
    await become('paused');
    expect(started()).toEqual([]);
    await pass(600_000);
    await become('moving');
    expect(started()).toEqual([next]);
  }
});

it('makes as many turns as it is asked, then rests', async () => {
  const { become } = await swell(4);
  expect(started()).toEqual([4]);
  // Past the 63 seconds that they take.
  await pass(70_000);
  await become('paused');
  await become('moving');
  expect(started()).toEqual([8]);
});

it('leaves from rest again once reduce motion is turned off', async () => {
  const { become } = await swell();
  await pass(16_000);
  await become('still');
  started();
  await become('moving');
  expect(started()).toEqual([2]);
});

it('starts nothing once it is gone', async () => {
  const { unmount } = await swell();
  started();
  await unmount();
  expect(started()).toEqual([]);
});
