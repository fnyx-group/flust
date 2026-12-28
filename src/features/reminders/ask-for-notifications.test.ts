import { openStorage, type Storage } from '@/data/open-storage';
import { err } from '@/domain/result';
import { askedSinceLaunch, askForNotifications } from '@/features/reminders/ask-for-notifications';
import { notifier } from '@/features/reminders/notifier';
import { onReminderSyncRequest } from '@/features/reminders/sync-requests';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

jest.mock('@/features/reminders/notifier', () => ({ notifier: { requestPermission: jest.fn() } }));

const REFUSED = { granted: false, canAskAgain: true, neverAsked: false };
const request = jest.mocked(notifier.requestPermission);
const systemScreen = jest.fn();
const lock = {
  withSystemScreen: <T>(task: () => Promise<T>) => {
    systemScreen();
    return task();
  },
};
let storage: Storage;

const waits = async () => unwrap(await storage.reminders.loadPromptOpen());

beforeEach(async () => {
  request.mockReset().mockResolvedValue(REFUSED);
  systemScreen.mockClear();
  storage = unwrap(await openStorage(createFakeStorage().deps));
});

it('stores that the prompt waits for an answer for as long as it is open', async () => {
  const sync = jest.fn();
  const stop = onReminderSyncRequest(sync);
  request.mockImplementation(async () => {
    expect(await waits()).toBe(true);
    expect(sync).not.toHaveBeenCalled();
    return REFUSED;
  });

  expect(askedSinceLaunch(storage)).toBe(false);
  expect(await askForNotifications(storage, lock)).toEqual(REFUSED);
  expect(await waits()).toBe(false);
  expect(askedSinceLaunch(storage)).toBe(true);
  expect(systemScreen).toHaveBeenCalledTimes(1);
  expect(sync).toHaveBeenCalledTimes(1);
  stop();
});

it('asks nothing when that cannot be stored', async () => {
  jest.spyOn(storage.reminders, 'savePromptOpen').mockResolvedValue(err('storage-failed'));
  expect(await askForNotifications(storage, lock)).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it('still waits after a request that failed', async () => {
  request.mockRejectedValue(new Error('No activity'));
  await expect(askForNotifications(storage, lock)).rejects.toThrow('No activity');
  expect(await waits()).toBe(true);
});
