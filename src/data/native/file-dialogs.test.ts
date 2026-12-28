import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';

import { closeFileDialog, fileDialogs } from '@/data/native/file-dialogs';
import { MAX_BACKUP_BYTES } from '@/domain/backup';

jest.mock('expo', () => ({ requireNativeModule: jest.fn() }));

const closeDialog = jest.fn(async () => undefined);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(requireNativeModule).mockReturnValue({ closeDialog });
});
afterEach(() => jest.restoreAllMocks());

it('closes the dialog of iOS', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await closeFileDialog();
  expect(closeDialog).toHaveBeenCalledTimes(1);
});

it('asks nothing of the Android module, which has no such call', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await closeFileDialog();
  expect(requireNativeModule).not.toHaveBeenCalled();
});

it('never holds back the lock, without the module or when it fails', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.mocked(requireNativeModule).mockImplementationOnce(() => {
    throw new Error('no module');
  });
  await expect(closeFileDialog()).resolves.toBeUndefined();
  closeDialog.mockRejectedValueOnce(new Error());
  await expect(closeFileDialog()).resolves.toBeUndefined();
});

// Were the two limits apart, a backup could be saved that no restore opens.
it('opens a backup up to the largest one that flust saves', async () => {
  const pickBackup = jest.fn(async () => null);
  jest.mocked(requireNativeModule).mockReturnValue({ pickBackup });
  await fileDialogs.pickBackup();
  expect(pickBackup.mock.calls).toEqual([[MAX_BACKUP_BYTES]]);
});
