import { deleteItemAsync } from 'expo-secure-store';

import { createExpoKeyStore } from '@/data/native/expo-key-store';

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  deleteItemAsync: jest.fn(async () => undefined),
}));

describe('the key store', () => {
  // On Android, that option deletes the keys of the database and of the error log together.
  it('erases a file that cannot be read only for an erase that the person confirmed', async () => {
    const store = createExpoKeyStore('database-key');

    await store.remove();
    expect(deleteItemAsync).toHaveBeenLastCalledWith('database-key', {
      keychainAccessible: 1,
      eraseUnreadable: false,
    });

    await store.remove({ confirmedErase: true });
    expect(deleteItemAsync).toHaveBeenLastCalledWith('database-key', {
      keychainAccessible: 1,
      eraseUnreadable: true,
    });
  });
});
