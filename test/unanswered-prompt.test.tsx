import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentType } from 'react';
import { Platform } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { openStorage, type Storage } from '@/data/open-storage';
import { MS_PER_MINUTE } from '@/domain/time';
import { BackupScreen } from '@/features/backup/backup-screen';
import { ExportScreen } from '@/features/export/export-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { LockSettingsScreen } from '@/features/lock/lock-settings-screen';
import { UNANSWERED_MS } from '@/features/lock/unanswered';
import { CheckScreen } from '@/features/restore/check-screen';
import { RestoreScreen } from '@/features/restore/restore-screen';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';

import { unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';

// The screens that ask for the phone's own check before they go on, when the system never answers
// it: going back is held while they wait, so they must end it themselves.

const mockPrompt: { answer: (result: { success: boolean }) => void } = {
  answer: () => undefined,
};
const mockWentOn = jest.fn(async () => ({ saved: true, name: 'file' }));
const mockHeld = jest.fn();
jest.mock('expo-local-authentication', () => ({
  authenticateAsync: () => new Promise((resolve) => (mockPrompt.answer = resolve)),
  cancelAuthenticate: async () => undefined,
  AuthenticationType: {},
  SecurityLevel: {},
}));
jest.mock('expo-router', () => ({
  usePreventRemove: (held: boolean) => mockHeld(held),
  useRouter: () => ({ back: () => undefined, replace: () => undefined }),
  useNavigation: () => ({ isFocused: () => true }),
  useCanGoBack: () => true,
}));
jest.mock('@/data/native/backup-native', () => ({
  backupNative: {
    seal: async (_: string, plain: Uint8Array) => plain,
    saveAs: () => mockWentOn(),
    pickBackup: () => mockWentOn(),
  },
}));
jest.mock('@/data/native/file-dialogs', () => ({
  fileDialogs: { saveAs: () => mockWentOn(), chooseExport: () => mockWentOn() },
}));
jest.mock('@/features/session/session-context', () => ({
  useSession: () => ({ journey: { startedAt: 0 } }),
}));
jest.mock('@/features/storage/storage-context', () => ({
  ...jest.requireActual<typeof import('@/features/storage/storage-context')>(
    '@/features/storage/storage-context',
  ),
  useRestore: () => mockWentOn,
  useCheckBackup: () => mockWentOn,
}));

const applySettings = jest.fn();
const lock: LockApi = {
  settings: { enabled: true, delay: MS_PER_MINUTE },
  security: { kind: 'passcode' },
  paused: false,
  locked: false,
  applySettings,
  refreshSecurity: async () => ({ kind: 'passcode' }),
  withSystemScreen: (task) => task(),
  withFileDialog: (open) => open(),
  whenOpen: async () => true,
};

const PASSPHRASE = 'correct horse battery';
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.press(button(name));

type Case = [string, ComponentType, () => Promise<void>, string];
const CASES: Case[] = [
  [
    'backup',
    BackupScreen,
    async () => {
      await fireEvent.changeText(screen.getByLabelText('Passphrase'), PASSPHRASE);
      await fireEvent.changeText(screen.getByLabelText('Confirm the passphrase'), PASSPHRASE);
      await press('Save the backup');
    },
    'No backup was made.',
  ],
  [
    'export',
    ExportScreen,
    async () => {
      await press('Export');
      const buttons = screen.getAllByRole('button', { name: 'Export' });
      await fireEvent.press(buttons[buttons.length - 1] ?? button('Export'));
    },
    'Nothing was exported.',
  ],
  ['restore', RestoreScreen, () => press('Choose the file'), 'Nothing was changed.'],
  ['check', CheckScreen, () => press('Choose the file'), 'No backup was checked.'],
  [
    'lock settings',
    LockSettingsScreen,
    () => fireEvent.press(screen.getByRole('switch')),
    'The lock stays on.',
  ],
];

let storage: Storage;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.replaceProperty(Platform, 'OS', 'android');
  storage = unwrap(await openStorage(createFakeStorage().deps));
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  jest.useRealTimers();
});

it.each(CASES)('gives the %s screen back, and never goes on', async (_, Screen, ask, notice) => {
  await render(
    <I18nextProvider i18n={createI18n('en')}>
      <StorageContext value={storage}>
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 375, height: 667 },
            insets: { top: 0, right: 0, bottom: 0, left: 0 },
          }}
        >
          <LockContext value={lock}>
            <Screen />
          </LockContext>
        </SafeAreaProvider>
      </StorageContext>
    </I18nextProvider>,
  );
  await ask();
  await act(async () => jest.advanceTimersByTime(UNANSWERED_MS - 1));
  expect(screen.queryByText(notice, { exact: false })).toBeNull();
  await act(async () => jest.advanceTimersByTime(1));
  expect(screen.getByText(notice, { exact: false })).toBeOnTheScreen();
  if (mockHeld.mock.calls.length > 0) expect(mockHeld).toHaveBeenLastCalledWith(false);

  await act(async () => mockPrompt.answer({ success: true }));
  expect(mockWentOn).not.toHaveBeenCalled();
  expect(applySettings).not.toHaveBeenCalled();
});
