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

it('saves the export in two steps on Android', async () => {
  const module = {
    chooseExport: jest.fn(async () => true),
    writeExport: jest.fn(async () => ({ saved: true, name: null })),
    discardExport: jest.fn(async () => false),
  };
  jest.mocked(requireNativeModule).mockReturnValue(module);
  const file = new Uint8Array([1]);
  expect(await fileDialogs.chooseExport('export.json')).toBe(true);
  expect(module.chooseExport).toHaveBeenCalledWith('export.json');
  expect(await fileDialogs.writeExport(file)).toEqual({ saved: true, name: null });
  expect(module.writeExport).toHaveBeenCalledWith(file);
  expect(await fileDialogs.discardExport()).toBe(false);
});

// Were the two limits apart, a backup could be saved that no restore opens.
it('opens a backup up to the largest one that flust saves', async () => {
  const pickBackup = jest.fn(async () => null);
  jest.mocked(requireNativeModule).mockReturnValue({ pickBackup });
  await fileDialogs.pickBackup();
  expect(pickBackup.mock.calls).toEqual([[MAX_BACKUP_BYTES]]);
});
