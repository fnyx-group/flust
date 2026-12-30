import { act, render } from '@testing-library/react-native';
import { createContext, use } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { COUNTDOWN_MS } from '@/domain/urge';
import { ClockContext } from '@/features/clock/clock-context';
import { createTickClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { KeepScreenOn } from '@/features/emergency/keep-screen-on';

// The screen stays on only while the breathing is seen: what the phone was last asked for.
const mockPhone = { on: new Set<string>(), refuses: false };
let mockFocused = true;
let mockLocked = false;
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: async (tag: string) => {
    if (mockPhone.refuses) throw new Error('No activity');
    mockPhone.on.add(tag);
  },
  deactivateKeepAwake: async (tag: string) => {
    if (mockPhone.refuses) throw new Error('No activity');
    mockPhone.on.delete(tag);
  },
}));
// For a test with two screens, whether each one is in front.
const mockInFront = createContext(true);
const mockUse = use;
jest.mock('expo-router', () => ({ useIsFocused: () => mockUse(mockInFront) && mockFocused }));
jest.mock('@/features/lock/lock-context', () => ({ useLock: () => ({ locked: mockLocked }) }));

let listeners: ((state: AppStateStatus) => void)[] = [];
const go = (state: AppStateStatus) =>
  act(async () => [...listeners].forEach((listener) => listener(state)));

async function breathe() {
  const clock = createTickClock(0, 1_000, nativeClockDeps);
  const urgeScreen = () => (
    <ClockContext value={clock}>
      <KeepScreenOn />
    </ClockContext>
  );
  const { rerender, unmount } = await render(urgeScreen());
  await act(async () => undefined);
  return { again: () => rerender(urgeScreen()), unmount };
}

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  Object.assign(mockPhone, { on: new Set(), refuses: false });
  mockFocused = true;
  mockLocked = false;
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    const heard = listener as (state: AppStateStatus) => void;
    listeners.push(heard);
    return { remove: () => void (listeners = listeners.filter((other) => other !== heard)) };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('keeps the screen on while the breathing runs in front', async () => {
  await breathe();
  expect(mockPhone.on.size).toBe(1);
});

it('lets the phone sleep at the end of the countdown', async () => {
  await breathe();
  await act(async () => jest.advanceTimersByTimeAsync(COUNTDOWN_MS - 1_000));
  expect(mockPhone.on.size).toBe(1);
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
  expect(mockPhone.on.size).toBe(0);
});

it('lets the phone sleep once the breathing is gone, by a way out or an error', async () => {
  const { unmount } = await breathe();
  await unmount();
  expect(mockPhone.on.size).toBe(0);
});

it('lets the phone sleep in the background, and holds it again on return', async () => {
  await breathe();
  await go('background');
  expect(mockPhone.on.size).toBe(0);
  await go('active');
  expect(mockPhone.on.size).toBe(1);
});

it.each([
  ['under the lock', () => (mockLocked = true)],
  ['under another screen', () => (mockFocused = false)],
])('lets the phone sleep %s', async (_, hide) => {
  const { again } = await breathe();
  hide();
  await again();
  expect(mockPhone.on.size).toBe(0);
});

it('goes on breathing when the phone refuses', async () => {
  mockPhone.refuses = true;
  const { unmount } = await breathe();
  await unmount();
  expect(mockPhone.on.size).toBe(0);
});

// The urge screen opens over a breathing, or closes over it, and the one that leaves the front may let
// go after the other one has asked.
it('keeps the screen on from one breathing to another, whichever is told first', async () => {
  const clock = createTickClock(0, 1_000, nativeClockDeps);
  const screens = (under: boolean, over: boolean) => (
    <ClockContext value={clock}>
      <mockInFront.Provider value={under}>
        <KeepScreenOn />
      </mockInFront.Provider>
      <mockInFront.Provider value={over}>
        <KeepScreenOn />
      </mockInFront.Provider>
    </ClockContext>
  );
  const { rerender } = await render(screens(true, false));
  for (const [under, over] of [
    [true, true],
    [false, true],
    [true, true],
    [true, false],
  ] as const) {
    await rerender(screens(under, over));
    await act(async () => undefined);
    expect(mockPhone.on.size).toBeGreaterThan(0);
  }
  await rerender(screens(false, false));
  await act(async () => undefined);
  expect(mockPhone.on.size).toBe(0);
});
