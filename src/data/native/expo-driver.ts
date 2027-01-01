import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { Connection } from '@/data/database';
import type { DatabaseDriver } from '@/data/storage-deps';

// Android can start the app's screen again while the one before is still writing, as when the text
// size of the phone changes: the new one opens the database beside it. SQLite gives up at once on a
// file that another connection is writing, unless it is told how long to wait. Shorter than the
// limit of an erase step (STEP_LIMIT_MS), so that closing behind a write that waits still ends in time.
const WAIT_MS = 2_000;

export const expoDriver: DatabaseDriver = {
  async open(name, key) {
    const db = await openDatabaseAsync(name, { useNewConnection: true });
    try {
      // The raw hex form skips SQLCipher's key derivation: the key is already 256 random bits.
      await db.execAsync(`PRAGMA key = "x'${key}'"`);
      await db.execAsync(`PRAGMA busy_timeout = ${WAIT_MS}`);
    } catch (error) {
      // The first error is what callers act on: a close that fails too must not replace it.
      await db.closeAsync().catch(() => undefined);
      throw error;
    }
    return toConnection(db);
  },
};

function toConnection(db: SQLiteDatabase): Connection {
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params = []) => {
      await db.runAsync(sql, [...params]);
    },
    all: (sql, params = []) => db.getAllAsync<Record<string, unknown>>(sql, [...params]),
    close: () => db.closeAsync(),
  };
}
