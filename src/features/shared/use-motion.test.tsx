import { act, renderHook } from '@testing-library/react-native';

import type { AppActivity } from '@/features/clock/minute-clock';
import { useMotion } from '@/features/shared/use-motion';

const mockPhone: {
  reduceMotion: boolean | null;
  focused: boolean;
  locked: boolean;
  listeners: Set<(activity: AppActivity) => void>;
} = { reduceMotion: false, focused: true, locked: false, listeners: new Set() };

jest.mock('expo-router', () => ({ useIsFocused: () => mockPhone.focused }));
jest.mock('@/features/shared/use-reduce-motion', () => ({
  useReduceMotion: () => mockPhone.reduceMotion,
}));
jest.mock('@/features/lock/lock-context', () => ({
  useLock: () => ({ locked: mockPhone.locked }),
}));
jest.mock('@/features/clock/native-clock', () => ({
  nativeClockDeps: {
    watchActivity: (listener: (activity: AppActivity) => void) => {
      mockPhone.listeners.add(listener);
      return () => mockPhone.listeners.delete(listener);
    },
  },
}));

const become = (activity: AppActivity) =>
  act(async () => mockPhone.listeners.forEach((listener) => listener(activity)));

beforeEach(() => {
  Object.assign(mockPhone, { reduceMotion: false, focused: true, locked: false });
  mockPhone.listeners.clear();
});

it('moves on the screen in view', async () => {
  const { result } = await renderHook(() => useMotion());
  expect(result.current).toBe('moving');
});

it.each([
  [true, 'still'],
  [null, 'unknown'],
])('when reduce motion reads %p, is %s, in view or not', async (reduce, motion) => {
  mockPhone.reduceMotion = reduce;
  const { result, rerender } = await renderHook(() => useMotion());
  expect(result.current).toBe(motion);
  mockPhone.focused = false;
  await rerender(undefined);
  expect(result.current).toBe(motion);
});

it.each(['focused', 'locked'] as const)('pauses when %s changes', async (key) => {
  const { result, rerender } = await renderHook(() => useMotion());
  mockPhone[key] = !mockPhone[key];
  await rerender(undefined);
  expect(result.current).toBe('paused');
});

it('pauses in the background, and stops listening once closed', async () => {
  const { result, unmount } = await renderHook(() => useMotion());
  await become('background');
  expect(result.current).toBe('paused');
  await become('foreground');
  expect(result.current).toBe('moving');
  await unmount();
  expect(mockPhone.listeners.size).toBe(0);
});
