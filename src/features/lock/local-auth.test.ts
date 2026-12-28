import { AppState, Platform } from 'react-native';

import { authenticate, deviceSecurity } from '@/features/lock/local-auth';
import { UNANSWERED_MS } from '@/features/lock/unanswered';

const mockAuthenticate = jest.fn(async () => ({ success: true }));
const mockCancel = jest.fn(async () => undefined);
const mockLevel = jest.fn(async () => 0);
const mockPasscodeNotSet = jest.fn(async (): Promise<unknown> => true);
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { passcodeNotSet: () => mockPasscodeNotSet() },
}));
jest.mock('expo-local-authentication', () => ({
  authenticateAsync: () => mockAuthenticate(),
  cancelAuthenticate: () => mockCancel(),
  getEnrolledLevelAsync: () => mockLevel(),
  supportedAuthenticationTypesAsync: async () => [2],
  AuthenticationType: { FINGERPRINT: 1, FACIAL_RECOGNITION: 2, IRIS: 3 },
  SecurityLevel: { NONE: 0, SECRET: 1 },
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

// A lock is paused, and flust opens without asking, on 'none' alone.
describe('the screen lock of the phone', () => {
  beforeEach(() => mockPasscodeNotSet.mockClear());

  it.each<['ios' | 'android', number, unknown, string]>([
    ['ios', 0, true, 'none'],
    ['ios', 0, false, 'unknown'],
    ['ios', 0, undefined, 'unknown'],
    ['ios', 1, true, 'passcode'],
    ['ios', 3, true, 'biometric'],
    ['android', 0, false, 'none'],
  ])('reads on %s, at level %p with no passcode %p, as %s', async (os, level, notSet, kind) => {
    jest.replaceProperty(Platform, 'OS', os);
    mockLevel.mockResolvedValueOnce(level);
    mockPasscodeNotSet.mockResolvedValueOnce(notSet);
    expect((await deviceSecurity()).kind).toBe(kind);
    mockPasscodeNotSet.mockReset().mockResolvedValue(true);
  });

  it('is unknown when iOS cannot say why it refuses', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    mockPasscodeNotSet.mockRejectedValueOnce(new Error('No answer'));
    expect(await deviceSecurity()).toEqual({ kind: 'unknown' });
  });
});
