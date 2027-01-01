import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { AccessibilityInfo, AppState, Platform, Share } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { openStorage } from '@/data/open-storage';
import { BackupScreen } from '@/features/backup/backup-screen';
import { ErrorReportScreen } from '@/features/errors/error-report-screen';
import { ExportScreen } from '@/features/export/export-screen';
import { LockGate } from '@/features/lock/lock-gate';
import { UNANSWERED_MS } from '@/features/lock/unanswered';
import { CheckScreen } from '@/features/restore/check-screen';
import { RestoreScreen } from '@/features/restore/restore-screen';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';

import { unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';

// The backup, export, restore and check screens behind the real lock, on iOS, where the system's dialogs
// show inside flust and so over its lock screen, and the error report on Android, whose share sheet
// takes flust out of the front, and the export on Android, written only once flust is open.

let mockElapsed = 3_600_000;
const mockScreenLock = jest.fn(async () => 1);
const mockCloseShareSheet = jest.fn(async () => undefined);
const mockModule = {
  saveAs: jest.fn(),
  chooseExport: jest.fn(),
  writeExport: jest.fn(),
  discardExport: jest.fn(async () => true),
  pickBackup: jest.fn(),
  seal: jest.fn(),
  closeDialog: jest.fn(async () => undefined),
};
jest.mock('expo', () => ({
  requireNativeModule: () => mockModule,
  // The status bar, which is not there in the tests.
  requireOptionalNativeModule: () => null,
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ timeZone: 'Europe/Paris' }],
}));
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => mockElapsed, closeShareSheet: () => mockCloseShareSheet() },
}));
jest.mock('expo-local-authentication', () => ({
  authenticateAsync: async () => ({ success: true }),
  cancelAuthenticate: async () => undefined,
  getEnrolledLevelAsync: () => mockScreenLock(),
  supportedAuthenticationTypesAsync: async () => [],
  AuthenticationType: {},
  SecurityLevel: { NONE: 0, SECRET: 1 },
}));
const mockEntry = { at: 0, kind: 'notifier-failed', name: null, code: null, frames: [] };
jest.mock('@/data/native', () => ({
  cipherLibrary: () => null,
  errorLog: { entries: async () => [mockEntry] },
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
  useCheckBackup: () => () => undefined,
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
  ['backup', BackupScreen, askBackup, "flust couldn't check your backup."],
  ['export', ExportScreen, askExport, "flust couldn't check the export."],
] as const)(
  'closes the dialog of the %s under the lock, and tells how it ended once unlocked',
  async (_, Screen, ask, notice) => {
    await launch(Screen);
    const dialog = hold(mockModule.saveAs);
    await ask();
    expect(mockModule.saveAs).toHaveBeenCalledTimes(1);
    expect(mockModule.closeDialog).not.toHaveBeenCalled();
    expect(mockCloseShareSheet).not.toHaveBeenCalled();

    await leaveAndComeBack();
    expect(isLocked()).toBe(true);
    expect(mockModule.closeDialog).toHaveBeenCalled();
    // The error report's own sheet shows over the lock screen too.
    expect(mockCloseShareSheet).toHaveBeenCalled();

    // What the module says of a dialog that left without a word.
    await dialog.reject('left-unchecked');
    expect(announce).not.toHaveBeenCalled();
    await press('Enter passcode');
    expect(screen.getByText(notice, { exact: false })).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith(expect.stringContaining(notice), { queue: true });
  },
);

it.each([
  ['restore', RestoreScreen],
  ['check', CheckScreen],
])('closes the dialog of the %s, and gives the screen back as it was', async (_, Screen) => {
  await launch(Screen);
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

it('opens no dialog when flust locked while the backup was encrypted, and says so', async () => {
  await launch(BackupScreen);
  const seal = hold(mockModule.seal);
  await askBackup();
  await leaveAndComeBack();
  await seal.resolve(new Uint8Array(1));
  expect(isLocked()).toBe(true);
  expect(announce).not.toHaveBeenCalled();
  await press('Enter passcode');
  expect(mockModule.saveAs).not.toHaveBeenCalled();
  expect(
    screen.getByText('flust locked in the meantime. No backup was made. Try again.'),
  ).toBeOnTheScreen();
  expect(announce).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Save the backup' })).toBeEnabled();
});

describe('the export on Android, with the lock set to "Immediately"', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockModule.writeExport.mockResolvedValue({ saved: true, name: 'flust-export.json' });
  });

  // The answer of the dialog comes while flust is still coming back.
  async function choosePlace(after: number) {
    await launch(ExportScreen);
    const dialog = hold(mockModule.chooseExport);
    await askExport();
    await go('background');
    mockElapsed += after;
    await dialog.resolve(true);
    expect(mockModule.writeExport).not.toHaveBeenCalled();
    await go('active');
  }

  it('writes the file at once after a short time in the dialog', async () => {
    await choosePlace(20_000);
    expect(isLocked()).toBe(false);
    expect(mockModule.writeExport).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Export saved')).toBeOnTheScreen();
  });

  it('writes the file only after the unlock when flust locked with the dialog open', async () => {
    await choosePlace(60_000);
    expect(isLocked()).toBe(true);
    expect(mockModule.writeExport).not.toHaveBeenCalled();
    await press('Enter passcode');
    expect(mockModule.writeExport).toHaveBeenCalledTimes(1);
    expect(mockModule.discardExport).not.toHaveBeenCalled();
    expect(screen.getByText('Export saved')).toBeOnTheScreen();
  });

  it.each([
    ['', true, "flust didn't stay open until the end. Nothing was exported. Try again."],
    [' and tells of an empty file left', false, /If you find an empty file/],
  ])('writes nothing when flust is left locked%s', async (_, deleted, notice) => {
    mockModule.discardExport.mockResolvedValueOnce(deleted);
    await choosePlace(60_000);
    await go('background');
    expect(mockModule.discardExport).toHaveBeenCalledTimes(1);
    await go('active');
    await press('Enter passcode');
    expect(mockModule.writeExport).not.toHaveBeenCalled();
    expect(screen.getByText(notice)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled();
  });
});

// Home again right after the dialog, before flust has read the screen lock and could lock.
it('says something true when flust is left before it could lock', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await launch(ExportScreen);
  const dialog = hold(mockModule.chooseExport);
  await askExport();
  await go('background');
  mockElapsed += 20_000;
  await dialog.resolve(true);
  mockScreenLock.mockReturnValueOnce(new Promise(() => undefined));
  await go('active');
  mockModule.discardExport.mockResolvedValueOnce(true);
  await go('background');
  expect(isLocked()).toBe(false);
  expect(mockModule.discardExport).toHaveBeenCalledTimes(1);
  expect(mockModule.writeExport).not.toHaveBeenCalled();
  expect(
    screen.getByText("flust didn't stay open until the end. Nothing was exported. Try again.", {
      includeHiddenElements: true,
    }),
  ).toBeOnTheScreen();
});

describe('the share sheet of the error report, with the lock set to "Immediately"', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    // Answers at once on Android, with flust still in front.
    jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  });

  async function shareAndComeBack(after: number) {
    await launch(ErrorReportScreen);
    await press('Share this report');
    expect(Share.share).toHaveBeenCalledTimes(1);
    await go('background');
    mockElapsed += after;
    await go('active');
  }

  it('does not lock flust on the way back', async () => {
    await shareAndComeBack(20_000);
    expect(isLocked()).toBe(false);

    // Only for the sheet: the next absence locks.
    await go('background');
    mockElapsed += 1;
    await go('active');
    expect(isLocked()).toBe(true);
  });

  it('locks it after a minute away, as for any system screen', async () => {
    await shareAndComeBack(60_000);
    expect(isLocked()).toBe(true);
  });
});
