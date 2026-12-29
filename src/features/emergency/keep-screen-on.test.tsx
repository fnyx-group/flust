import { act, render } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { URGE_WAVE_MS } from '@/domain/urge';
import { ClockContext } from '@/features/clock/clock-context';
import { createTickClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { BreathingFlower } from '@/features/emergency/breathing-flower';

// The screen stays on only while the breathing is seen: what the phone was last asked for.
const mockPhone = { on: new Set<string>(), refuses: false };
let mockFocused = true;
let mockLocked = false;
let mockReduceMotion = false;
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
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('@/features/lock/lock-context', () => ({ useLock: () => ({ locked: mockLocked }) }));
jest.mock('@/features/shared/use-reduce-motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

let listeners: ((state: AppStateStatus) => void)[] = [];
const go = (state: AppStateStatus) =>
  act(async () => [...listeners].forEach((listener) => listener(state)));

async function breathe() {
  const clock = createTickClock(0, 1_000, nativeClockDeps);
  const flower = () => (
    <ClockContext value={clock}>
      <BreathingFlower size={280} />
    </ClockContext>
  );
  const { rerender, unmount } = await render(flower());
  await act(async () => undefined);
  return { again: () => rerender(flower()), unmount };
}

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  Object.assign(mockPhone, { on: new Set(), refuses: false });
  mockFocused = true;
  mockLocked = false;
  mockReduceMotion = false;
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

it('keeps the screen on while the breathing runs in front, with Reduce Motion too', async () => {
  await breathe();
  expect(mockPhone.on.size).toBe(1);
  mockPhone.on.clear();
  mockReduceMotion = true;
  await breathe();
  expect(mockPhone.on.size).toBe(1);
});

it('lets the phone sleep at the end of the countdown', async () => {
  await breathe();
  await act(async () => jest.advanceTimersByTimeAsync(URGE_WAVE_MS - 1_000));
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
