import { Platform } from 'react-native';

import { closeShareSheet } from '@/features/errors/share-report';

const mockClose = jest.fn(async () => undefined);
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { closeShareSheet: () => mockClose() },
}));

beforeEach(() => mockClose.mockClear());
afterEach(() => jest.restoreAllMocks());

it('closes the share sheet on iOS, where it shows over the lock screen', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await closeShareSheet();
  expect(mockClose).toHaveBeenCalledTimes(1);
});

it('asks nothing of Android, whose module has no such call', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await closeShareSheet();
  expect(mockClose).not.toHaveBeenCalled();
});

it('never holds back the lock when it fails', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  mockClose.mockRejectedValueOnce(new Error('No screen'));
  await expect(closeShareSheet()).resolves.toBeUndefined();
});
