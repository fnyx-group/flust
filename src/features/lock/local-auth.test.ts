import { AppState, Platform } from 'react-native';

import { authenticate } from '@/features/lock/local-auth';
import { UNANSWERED_MS } from '@/features/lock/unanswered';

const mockAuthenticate = jest.fn(async () => ({ success: true }));
const mockCancel = jest.fn(async () => undefined);
jest.mock('expo-local-authentication', () => ({
  authenticateAsync: () => mockAuthenticate(),
  cancelAuthenticate: () => mockCancel(),
  AuthenticationType: {},
  SecurityLevel: {},
}));

const LABELS = { prompt: 'Unlock flust', cancel: 'Cancel' };

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  mockCancel.mockClear();
});

// The module answers 'app_cancel' to every prompt while an earlier one has not answered.
it('closes a prompt left unanswered on Android first, without waiting for it', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  mockCancel.mockReturnValueOnce(new Promise(() => undefined));
  await expect(authenticate(LABELS)).resolves.toBe('success');
  const [closed] = mockCancel.mock.invocationCallOrder;
  const [asked] = mockAuthenticate.mock.invocationCallOrder;
  expect(closed).toBeLessThan(asked ?? 0);
});

it('still asks when closing it fails', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  mockCancel.mockRejectedValueOnce(new Error('no activity'));
  await expect(authenticate(LABELS)).resolves.toBe('success');
});

it('does not call it on iOS, which does not have it', async () => {
  await expect(authenticate(LABELS)).resolves.toBe('success');
  expect(mockCancel).not.toHaveBeenCalled();
});

it('reads as interrupted when the system never answers, but not while the prompt is open', async () => {
  jest.useFakeTimers();
  let go: (state: 'active' | 'inactive') => void = () => undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    go = listener;
    return { remove: () => undefined };
  });
  mockAuthenticate.mockReturnValueOnce(new Promise(() => undefined));
  const ended = jest.fn();
  void authenticate(LABELS).then(ended);
  go('inactive');
  await jest.advanceTimersByTimeAsync(60 * UNANSWERED_MS);
  expect(ended).not.toHaveBeenCalled();
  go('active');
  await jest.advanceTimersByTimeAsync(UNANSWERED_MS);
  expect(ended).toHaveBeenCalledWith('interrupted');
});
