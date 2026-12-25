import { AppState, Platform } from 'react-native';

import { UNANSWERED_MS, whenUnanswered } from '@/features/lock/unanswered';

const { currentState } = AppState;
let listeners: [string, (state?: string) => void][];

beforeEach(() => {
  jest.useFakeTimers();
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
    const entry: (typeof listeners)[number] = [type, listener as (state?: string) => void];
    listeners.push(entry);
    return { remove: () => void (listeners = listeners.filter((other) => other !== entry)) };
  });
});

afterEach(() => {
  AppState.currentState = currentState;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function emit(type: string, state?: string) {
  for (const [heard, listener] of listeners) if (heard === type) listener(state);
}

it('calls back once, after a while in front', () => {
  const callback = jest.fn();
  whenUnanswered(callback);
  jest.advanceTimersByTime(UNANSWERED_MS - 1);
  expect(callback).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(callback).toHaveBeenCalledTimes(1);
  expect(listeners).toHaveLength(0);
});

it.each(['inactive', 'background'])('waits while a system screen makes flust %s', (state) => {
  const callback = jest.fn();
  whenUnanswered(callback);
  jest.advanceTimersByTime(UNANSWERED_MS - 1);
  emit('change', state);
  jest.advanceTimersByTime(60 * UNANSWERED_MS);
  emit('change', 'active');
  jest.advanceTimersByTime(UNANSWERED_MS - 1);
  expect(callback).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(callback).toHaveBeenCalledTimes(1);
});

it('waits for the return when flust has already left', () => {
  AppState.currentState = 'background';
  const callback = jest.fn();
  whenUnanswered(callback);
  jest.advanceTimersByTime(60 * UNANSWERED_MS);
  expect(callback).not.toHaveBeenCalled();
  emit('change', 'active');
  jest.advanceTimersByTime(UNANSWERED_MS);
  expect(callback).toHaveBeenCalledTimes(1);
});

it('waits on Android while a prompt over flust has the focus, even across a sleep', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const callback = jest.fn();
  whenUnanswered(callback);
  emit('blur');
  emit('change', 'background');
  emit('change', 'active');
  jest.advanceTimersByTime(60 * UNANSWERED_MS);
  expect(callback).not.toHaveBeenCalled();
  emit('focus');
  jest.advanceTimersByTime(UNANSWERED_MS);
  expect(callback).toHaveBeenCalledTimes(1);
  expect(listeners).toHaveLength(0);
});

it('never listens to the focus on iOS, which has no such event', () => {
  whenUnanswered(() => undefined);
  expect(listeners.map(([type]) => type)).toEqual(['change']);
});

it('does not call back once stopped', () => {
  const callback = jest.fn();
  whenUnanswered(callback)();
  jest.advanceTimersByTime(UNANSWERED_MS);
  expect(callback).not.toHaveBeenCalled();
  expect(listeners).toHaveLength(0);
});
