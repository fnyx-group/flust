import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';

import { closeFileDialog } from '@/data/native/file-dialogs';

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
