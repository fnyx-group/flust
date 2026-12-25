import { createErrorLog } from '@/data/error-log-store';
import { openStorage } from '@/data/open-storage';
import { resetStorage } from '@/data/reset-storage';
import type { KeyStore } from '@/data/storage-key';
import type { ErrorEntry } from '@/domain/error-log';
import { err, ok } from '@/domain/result';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';

const JOURNEY = journeyOf(Date.UTC(2026, 0, 1));

const FAILURE: ErrorEntry = {
  at: 1,
  kind: 'storage-failure',
  route: null,
  name: null,
  code: 'key-unavailable',
  frames: [],
};

// expo-secure-store on Android, as patched: one Keystore key encrypts the items of the database and
// of the error log. A Keystore that fails throws, and a read deletes nothing. An item whose key is
// gone, or was replaced, reads as null.
function createFakeAndroidStore() {
  const items = new Map<string, { value: string; encryptedWith: number }>();
  let created = 0;
  const android = {
    items,
    keystoreKey: null as number | null,
    failing: false,
    store(name: string): KeyStore {
      function answer() {
        if (android.failing) throw new Error('Failed to obtain information about key');
      }
      return {
        async get() {
          const item = items.get(name);
          if (item === undefined) return null;
          answer();
          return item.encryptedWith === android.keystoreKey ? item.value : null;
        },
        async set(value) {
          answer();
          android.keystoreKey ??= created += 1;
          items.set(name, { value, encryptedWith: android.keystoreKey });
        },
        async remove() {
          items.delete(name);
        },
      };
    },
  };
  return android;
}

// A phone with a journey and an error log, whose keys share the Keystore key.
async function phone() {
  const android = createFakeAndroidStore();
  const fake = createFakeStorage();
  const deps = { ...fake.deps, keyStore: android.store('database-key') };
  let file: Uint8Array | null = null;
  const launchLog = () =>
    createErrorLog({
      keyStore: android.store('diagnostics-key'),
      randomBytes: fake.randomBytes,
      box: { seal: async (plain) => plain, open: async (sealed) => sealed },
      file: {
        read: async () => file,
        write: async (bytes) => {
          file = bytes;
        },
        remove: async () => {
          file = null;
        },
      },
    });

  await (await openedStorage()).close();
  fake.keyStore.value = android.items.get('database-key')?.value ?? null;
  await seedJourney(fake, JOURNEY);
  await launchLog().record({ ...FAILURE, code: 'storage-unavailable' });

  async function openedStorage() {
    return unwrap(await openStorage(deps));
  }
  return { android, deps, launchLog, openedStorage };
}

describe('a Keystore that fails for a while', () => {
  it('keeps the keys and the data, though the error log records the failure', async () => {
    const { android, deps, launchLog, openedStorage } = await phone();
    const before = new Map(android.items);
    android.failing = true;

    expect(await openStorage(deps)).toEqual(err('key-unavailable'));
    const log = launchLog();
    await log.record(FAILURE);

    expect(android.items).toEqual(before);
    android.failing = false;
    const storage = await openedStorage();
    expect(unwrap(await storage.journey.load())).toEqual(JOURNEY);
    expect(await log.entries()).toHaveLength(2);
  });

  it('lets an erase remove both keys', async () => {
    const { android, deps, launchLog } = await phone();
    android.failing = true;

    expect(await resetStorage(deps, null)).toEqual(ok(undefined));
    expect(await launchLog().clear()).toEqual(ok(undefined));

    expect(android.items.size).toBe(0);
  });
});

describe('a Keystore key that is gone', () => {
  it('offers a reset, which starts fresh next to the item left by the error log', async () => {
    const { android, deps, openedStorage } = await phone();
    android.keystoreKey = null;

    expect(await openStorage(deps)).toEqual(err('key-missing'));
    expect(android.items.size).toBe(2);

    expect(await resetStorage(deps, null)).toEqual(ok(undefined));
    const storage = await openedStorage();
    expect(await storage.journey.load()).toEqual(ok(null));
  });

  it('still offers a reset once the error log has created a new key', async () => {
    const { android, deps, launchLog, openedStorage } = await phone();
    android.keystoreKey = null;

    await launchLog().record({ ...FAILURE, code: 'key-missing' });
    expect(android.keystoreKey).not.toBeNull();
    expect(await openStorage(deps)).toEqual(err('key-missing'));

    expect(await resetStorage(deps, null)).toEqual(ok(undefined));
    await openedStorage();
  });
});
