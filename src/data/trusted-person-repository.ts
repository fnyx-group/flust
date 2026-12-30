import type { Database } from '@/data/database';
import { readSetting, removeSetting, SETTING_KEYS, writeSetting } from '@/data/setting-store';
import { attempt, type StorageError } from '@/data/storage-error';
import {
  decodeTrustedPerson,
  encodeTrustedPerson,
  type StoredPerson,
} from '@/data/trusted-person-codec';
import { ok, type Result } from '@/domain/result';
import type { TrustedPerson } from '@/domain/trusted-person';

// One person at most, so a row of the settings: no change of schema, and a backup that an older
// flust still opens, without the person (docs/decisions/0075-trusted-person.md).
export type TrustedPersonRepository = {
  load(): Promise<Result<StoredPerson, StorageError>>;
  save(person: TrustedPerson): Promise<Result<void, StorageError>>;
  remove(): Promise<Result<void, StorageError>>;
};

export function createTrustedPersonRepository(db: Database): TrustedPersonRepository {
  return {
    load: () =>
      attempt(async () =>
        ok(decodeTrustedPerson(await readSetting(db, SETTING_KEYS.trustedPerson))),
      ),
    save: (person) =>
      attempt(async () => {
        const value = encodeTrustedPerson(person);
        await db.transaction((tx) => writeSetting(tx, SETTING_KEYS.trustedPerson, value));
        return ok(undefined);
      }),
    remove: () =>
      attempt(async () => {
        await db.transaction((tx) => removeSetting(tx, SETTING_KEYS.trustedPerson));
        return ok(undefined);
      }),
  };
}
