import { act, renderHook } from '@testing-library/react-native';
import { useLayoutEffect } from 'react';
import { AppState } from 'react-native';

import type { AppActivity } from '@/features/clock/minute-clock';
import { useInView, useLockMotion, useMotion } from '@/features/shared/use-motion';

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

const { currentState } = AppState;
afterEach(() => {
  AppState.currentState = currentState;
});

beforeEach(() => {
  AppState.currentState = 'active';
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

it('moves on the lock screen while flust is locked, and pauses in the background', async () => {
  mockPhone.locked = true;
  mockPhone.focused = false;
  const { result } = await renderHook(() => useLockMotion());
  expect(result.current).toBe('moving');
  await become('background');
  expect(result.current).toBe('paused');
});

// flust can lock while it is away, and Android can draw a screen again there.
describe('on a screen that first shows in the background', () => {
  it.each([
    ['the lock screen', useLockMotion],
    ['any other', useMotion],
  ])('is paused until flust is back in front: %s', async (_, useIt) => {
    AppState.currentState = 'background';
    const seen: string[] = [];
    const { result } = await renderHook(() => {
      const motion = useIt();
      seen.push(motion);
      return motion;
    });
    expect(new Set(seen)).toEqual(new Set(['paused']));
    await become('foreground');
    expect(result.current).toBe('moving');
  });

  it('does not count as seen', async () => {
    AppState.currentState = 'background';
    const { result } = await renderHook(() => useInView());
    expect(result.current).toBe(false);
    await become('foreground');
    expect(result.current).toBe(true);
  });

  it.each([
    ['active', 'moving'],
    ['background', 'paused'],
  ])('hears that flust became %s before it listened', async (state, motion) => {
    AppState.currentState = state === 'active' ? 'background' : 'active';
    const { result } = await renderHook(() => {
      useLayoutEffect(() => {
        AppState.currentState = state;
      }, []);
      return useMotion();
    });
    expect(result.current).toBe(motion);
  });
});

// On iOS, under the notification center or the prompt of Face ID, where the screen still shows.
it('moves while flust is inactive', async () => {
  AppState.currentState = 'inactive';
  const { result } = await renderHook(() => useLockMotion());
  expect(result.current).toBe('moving');
});
