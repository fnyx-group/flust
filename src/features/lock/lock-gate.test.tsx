import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { openStorage } from '@/data/open-storage';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import { authenticate, deviceSecurity, type DeviceSecurity } from '@/features/lock/local-auth';
import { LockGate } from '@/features/lock/lock-gate';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

let mockElapsed = 3_600_000;
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => mockElapsed },
}));
jest.mock('@/features/lock/local-auth', () => ({
  authenticate: jest.fn(async () => 'success'),
  deviceSecurity: jest.fn(async () => ({ kind: 'passcode' })),
}));
jest.mock('@/features/lock/privacy-screen', () => ({ protectScreen: () => undefined }));
jest.mock('@/features/errors/launch-context', () => ({
  useFirstScreenShown: () => () => undefined,
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

afterEach(() => jest.restoreAllMocks());

// The lock can come while flust is in the background, where no prompt may open by itself.
it('locks an app that left again at once, and asks only once it is tapped', async () => {
  const listeners: ((state: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener as (state: string) => void);
    return { remove: () => undefined };
  });
  const go = (state: string) => act(async () => listeners.forEach((listener) => listener(state)));
  const storage = unwrap(await openStorage(createFakeStorage().deps));
  unwrap(await storage.lock.saveSettings({ enabled: true, delay: MS_PER_MINUTE }));
  await render(
    <I18nextProvider i18n={createI18n('en')}>
      <StorageContext value={storage}>
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 375, height: 667 },
            insets: { top: 0, right: 0, bottom: 0, left: 0 },
          }}
        >
          <LockGate>
            <Text>Private</Text>
          </LockGate>
        </SafeAreaProvider>
      </StorageContext>
    </I18nextProvider>,
  );
  const unlock = () => screen.getByRole('button', { name: 'Enter passcode' });
  await act(async () => undefined);
  await fireEvent.press(unlock());
  expect(screen.getByText('Private')).toBeOnTheScreen();
  expect(authenticate).toHaveBeenCalledTimes(1);

  let answer: (security: DeviceSecurity) => void = () => undefined;
  jest.mocked(deviceSecurity).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  await go('background');
  mockElapsed += MS_PER_HOUR;
  await go('active');
  expect(screen.queryByRole('button', { name: 'Enter passcode' })).toBeNull();
  await go('background');
  await act(async () => answer({ kind: 'passcode' }));
  expect(unlock()).toBeOnTheScreen();
  mockElapsed += 2_000;
  await go('active');
  expect(unlock()).toBeOnTheScreen();
  expect(authenticate).toHaveBeenCalledTimes(1);

  await fireEvent.press(unlock());
  expect(authenticate).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('button', { name: 'Enter passcode' })).toBeNull();
});
