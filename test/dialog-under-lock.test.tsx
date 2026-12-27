import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { AccessibilityInfo, AppState, Platform } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { openStorage } from '@/data/open-storage';
import { BackupScreen } from '@/features/backup/backup-screen';
import { ExportScreen } from '@/features/export/export-screen';
import { LockGate } from '@/features/lock/lock-gate';
import { UNANSWERED_MS } from '@/features/lock/unanswered';
import { RestoreScreen } from '@/features/restore/restore-screen';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';

import { unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';

// The backup, export and restore screens behind the real lock, on iOS, where the system's dialogs
// show inside flust and so over its lock screen.

let mockElapsed = 3_600_000;
const mockModule = {
  saveAs: jest.fn(),
  pickBackup: jest.fn(),
  seal: jest.fn(),
  closeDialog: jest.fn(async () => undefined),
};
jest.mock('expo', () => ({ requireNativeModule: () => mockModule }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ timeZone: 'Europe/Paris' }],
}));
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => mockElapsed },
}));
jest.mock('expo-local-authentication', () => ({
  authenticateAsync: async () => ({ success: true }),
  cancelAuthenticate: async () => undefined,
  getEnrolledLevelAsync: async () => 1,
  supportedAuthenticationTypesAsync: async () => [],
  AuthenticationType: {},
  SecurityLevel: { NONE: 0, SECRET: 1 },
}));
jest.mock('@/features/lock/privacy-screen', () => ({ protectScreen: () => undefined }));
jest.mock('@/features/errors/launch-context', () => ({
  useFirstScreenShown: () => () => undefined,
}));
jest.mock('expo-router', () => ({
  usePreventRemove: () => undefined,
  useRouter: () => ({ back: () => undefined, replace: () => undefined }),
  useNavigation: () => ({ isFocused: () => true }),
  useCanGoBack: () => true,
}));
jest.mock('@/features/session/session-context', () => ({
  useSession: () => ({ journey: { startedAt: 0 } }),
}));
jest.mock('@/features/storage/storage-context', () => ({
  ...jest.requireActual<typeof import('@/features/storage/storage-context')>(
    '@/features/storage/storage-context',
  ),
  useRestore: () => () => undefined,
}));
// The sheet says that it is gone as soon as it is confirmed.
jest.mock('@/ui/confirm-sheet', () => {
  const { Button } = jest.requireActual<typeof import('@/ui/button')>('@/ui/button');
  return {
    ConfirmSheet: (props: { visible: boolean; onConfirm(): void; onDismissed?(): void }) =>
      props.visible && (
        <Button
          label="Confirm"
          onPress={() => {
            props.onConfirm();
            props.onDismissed?.();
          }}
        />
      ),
  };
});

const PASSPHRASE = 'correct horse battery';
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const isLocked = () => screen.queryByRole('button', { name: 'Enter passcode' }) !== null;
const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');

let listeners: ((state: string) => void)[] = [];
const go = (state: string) =>
  act(async () => [...listeners].forEach((listener) => listener(state)));

// The dialog of the native module, held open until it is told how it ended.
function hold(call: jest.Mock) {
  let settle: { resolve(value: unknown): void; reject(error: Error): void } | null = null;
  call.mockImplementationOnce(
    () => new Promise((resolve, reject) => (settle = { resolve, reject })),
  );
  return {
    resolve: (value: unknown) => act(async () => settle?.resolve(value)),
    reject: (code: string) =>
      act(async () => settle?.reject(Object.assign(new Error(code), { code }))),
  };
}

async function launch(Screen: ComponentType) {
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    const heard = listener as (state: string) => void;
    listeners.push(heard);
    return { remove: () => void (listeners = listeners.filter((other) => other !== heard)) };
  });
  const storage = unwrap(await openStorage(createFakeStorage().deps));
  unwrap(await storage.lock.saveSettings({ enabled: true, delay: 0 }));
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
            <Screen />
          </LockGate>
        </SafeAreaProvider>
      </StorageContext>
    </I18nextProvider>,
  );
  await act(async () => undefined);
  await press('Enter passcode');
}

async function leaveAndComeBack() {
  await act(async () => jest.advanceTimersByTime(UNANSWERED_MS));
  await go('background');
  mockElapsed += 1;
  await go('active');
}

async function askBackup() {
  await fireEvent.changeText(screen.getByLabelText('Passphrase'), PASSPHRASE);
  await fireEvent.changeText(screen.getByLabelText('Confirm the passphrase'), PASSPHRASE);
  await press('Save the backup');
}

async function askExport() {
  await press('Export');
  await press('Confirm');
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'ios');
  mockModule.seal.mockImplementation(async (_: string, plain: Uint8Array) => plain);
});
afterEach(() => jest.useRealTimers());

it.each([
  ['backup', BackupScreen, askBackup, "flust couldn't check the backup."],
  ['export', ExportScreen, askExport, "flust couldn't check the export."],
] as const)(
  'closes the dialog of the %s under the lock, and tells how it ended once unlocked',
  async (_, Screen, ask, notice) => {
    await launch(Screen);
    const dialog = hold(mockModule.saveAs);
    await ask();
    expect(mockModule.saveAs).toHaveBeenCalledTimes(1);
    expect(mockModule.closeDialog).not.toHaveBeenCalled();

    await leaveAndComeBack();
    expect(isLocked()).toBe(true);
    expect(mockModule.closeDialog).toHaveBeenCalled();

    // What the module says of a dialog that left without a word.
    await dialog.reject('left-unchecked');
    expect(announce).not.toHaveBeenCalled();
    await press('Enter passcode');
    expect(screen.getByText(notice, { exact: false })).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(expect.stringContaining(notice), { queue: true });
  },
);

it('closes the dialog of the restore, and gives the screen back as it was', async () => {
  await launch(RestoreScreen);
  const dialog = hold(mockModule.pickBackup);
  await press('Choose the file');
  await leaveAndComeBack();
  expect(mockModule.closeDialog).toHaveBeenCalled();
  await dialog.resolve(null);
  await press('Enter passcode');
  expect(screen.getByRole('button', { name: 'Choose the file' })).toBeEnabled();
  expect(announce).not.toHaveBeenCalled();
});

it('reads what became of the file of a restore only once unlocked', async () => {
  await launch(RestoreScreen);
  const dialog = hold(mockModule.pickBackup);
  await press('Choose the file');
  await leaveAndComeBack();
  await dialog.reject('too-large');
  expect(announce).not.toHaveBeenCalled();
  await press('Enter passcode');
  expect(announce).toHaveBeenCalledTimes(1);
  expect(announce).toHaveBeenCalledWith(expect.stringContaining("isn't a flust backup"), {
    queue: true,
  });
});

it('opens no dialog when flust locked while the backup was encrypted', async () => {
  await launch(BackupScreen);
  const seal = hold(mockModule.seal);
  await askBackup();
  await leaveAndComeBack();
  await seal.resolve(new Uint8Array(1));
  expect(isLocked()).toBe(true);
  await press('Enter passcode');
  expect(mockModule.saveAs).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save the backup' })).toBeEnabled();
});
