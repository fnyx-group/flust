import { DatabaseSync } from 'node:sqlite';

import type { Connection, Row, SqlValue } from '@/data/database';
import type { DatabaseDriver, DatabaseFiles, VideoFiles } from '@/data/storage-deps';

type StoredFile = { readonly bytes: Uint8Array; readonly key: string };

type FileOperation = keyof DatabaseFiles | 'open' | 'list-videos' | 'remove-video';

// 'garbage' replaces the whole file, 'pages' wipes a page after the header, 'freelist' leaves
// every page readable but makes the header inconsistent, which only an integrity check notices,
// and 'truncated' keeps only the first half, as a copy cut short does.
type Damage = 'garbage' | 'pages' | 'freelist' | 'truncated';

export type FakeDiskOptions = {
  // Simulates a build where the SQLCipher plugin is missing: PRAGMA cipher_version returns nothing.
  withoutCipher?: boolean;
};

export type FakeDisk = {
  files: DatabaseFiles;
  driver: DatabaseDriver;
  stored: Map<string, StoredFile>;
  videoFiles: VideoFiles;
  // The names of the files in the video folder.
  videos: Set<string>;
  openConnections(): number;
  failNext(operation: FileOperation, name?: string): void;
  // The next copy from `name` writes half the file to its destination, then fails, like a
  // process killed while copying.
  interruptNextCopy(name?: string): void;
  damage(name: string, damage: Damage): void;
  query(name: string, sql: string): Row[];
};

// SQLite's side files, removed before the database as the app's own files do.
const SIDE_SUFFIXES = ['-journal', '-wal', '-shm'];

// An in-memory stand-in for the database directory and SQLCipher. Each file is a serialized
// SQLite database tagged with the key it was created with; opening it with another key fails the
// way SQLCipher does, on the first read. Writes reach the "file" as soon as they are committed.
// A `-journal` file holds the pages a transaction cut short would roll back to: opening a
// database next to one applies it, as SQLite does with a hot journal.
export function createFakeDisk({ withoutCipher = false }: FakeDiskOptions = {}): FakeDisk {
  const stored = new Map<string, StoredFile>();
  const videos = new Set<string>();
  const failures: { operation: FileOperation; name: string | undefined }[] = [];
  const interruptedCopies: (string | undefined)[] = [];
  let open = 0;

  function failIfPlanned(operation: FileOperation, name: string) {
    const index = failures.findIndex(
      (failure) =>
        failure.operation === operation && (failure.name === undefined || failure.name === name),
    );
    if (index === -1) return;
    failures.splice(index, 1);
    throw new Error(`Planned ${operation} failure on ${name}`);
  }

  function existing(name: string): StoredFile {
    const file = stored.get(name);
    if (!file) throw new Error(`No such file: ${name}`);
    return file;
  }

  function rollBackHotJournal(name: string) {
    const journal = stored.get(`${name}-journal`);
    if (!journal) return;
    stored.set(name, journal);
    stored.delete(`${name}-journal`);
  }

  const files: DatabaseFiles = {
    async exists(name) {
      failIfPlanned('exists', name);
      return stored.has(name);
    },
    async copy(from, to) {
      failIfPlanned('copy', from);
      const file = existing(from);
      const interrupted = interruptedCopies.findIndex(
        (name) => name === undefined || name === from,
      );
      if (interrupted !== -1) {
        interruptedCopies.splice(interrupted, 1);
        stored.set(to, { key: file.key, bytes: damaged(file.bytes, 'truncated') });
        throw new Error(`Copy of ${from} interrupted`);
      }
      stored.set(to, { key: file.key, bytes: file.bytes.slice() });
    },
    async move(from, to) {
      failIfPlanned('move', from);
      stored.set(to, existing(from));
      stored.delete(from);
    },
    async remove(name) {
      for (const file of [...SIDE_SUFFIXES.map((suffix) => `${name}${suffix}`), name]) {
        failIfPlanned('remove', file);
        stored.delete(file);
      }
    },
  };

  const videoFiles: VideoFiles = {
    async list() {
      failIfPlanned('list-videos', 'videos');
      return [...videos];
    },
    async remove(name) {
      failIfPlanned('remove-video', name);
      videos.delete(name);
    },
  };

  const driver: DatabaseDriver = {
    async open(name, key) {
      failIfPlanned('open', name);
      rollBackHotJournal(name);
      const file = stored.get(name);
      const db = new DatabaseSync(':memory:');
      const readable = file === undefined || (file.key === key && deserialize(db, file.bytes));
      let seen = file?.bytes;
      // Outside a transaction, a connection sees what other connections committed to the file.
      const refresh = () => {
        const current = stored.get(name)?.bytes;
        if (!db.isTransaction && current !== undefined && current !== seen) {
          db.deserialize(current);
          seen = current;
        }
      };
      const persist = () => {
        if (db.isTransaction) return;
        seen = db.serialize();
        stored.set(name, { bytes: seen, key });
      };
      if (!file) persist();
      open += 1;
      return fakeConnection({
        db,
        readable,
        withoutCipher,
        refresh,
        persist,
        onClose: () => {
          open -= 1;
        },
      });
    },
  };

  return {
    files,
    driver,
    stored,
    videoFiles,
    videos,
    openConnections: () => open,
    failNext(operation, name) {
      failures.push({ operation, name });
    },
    interruptNextCopy(name) {
      interruptedCopies.push(name);
    },
    damage(name, damage) {
      const file = existing(name);
      stored.set(name, { key: file.key, bytes: damaged(file.bytes, damage) });
    },
    query(name, sql) {
      const db = new DatabaseSync(':memory:');
      db.deserialize(existing(name).bytes);
      const rows = db.prepare(sql).all() as Row[];
      db.close();
      return rows.map((row) => ({ ...row }));
    },
  };
}

const PAGE_SIZE = 4096;
const FREELIST_COUNT_OFFSET = 39;

function deserialize(db: DatabaseSync, bytes: Uint8Array): boolean {
  try {
    db.deserialize(bytes);
    return true;
  } catch {
    return false;
  }
}

function damaged(bytes: Uint8Array, damage: Damage): Uint8Array {
  if (damage === 'garbage') return new Uint8Array(bytes.length).fill(7);
  if (damage === 'truncated') return bytes.slice(0, Math.floor(bytes.length / 2));
  const copy = new Uint8Array(bytes);
  if (damage === 'pages') copy.fill(0xff, PAGE_SIZE, 2 * PAGE_SIZE);
  else copy[FREELIST_COUNT_OFFSET] = 3;
  return copy;
}

// Node gives SQLite's code beside the message, expo-sqlite in it.
function asExpo<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    // Not an Error of this realm, under Jest.
    const { errcode, message } = error as { errcode?: number; message: string };
    if (errcode === undefined) throw error;
    throw new Error(`Error code ${errcode}: ${message}`);
  }
}

type FakeConnectionOptions = {
  db: DatabaseSync;
  readable: boolean;
  withoutCipher: boolean;
  refresh: () => void;
  persist: () => void;
  onClose: () => void;
};

function fakeConnection({
  db,
  readable,
  withoutCipher,
  refresh,
  persist,
  onClose,
}: FakeConnectionOptions): Connection {
  // These pragmas read no page, so they answer even with a wrong key, as in SQLCipher.
  function cipherVersion(sql: string): Row[] | null {
    const pragma = /^\s*PRAGMA (cipher_version|cipher_provider_version)\s*$/i.exec(sql)?.[1];
    if (pragma === undefined) return null;
    if (withoutCipher) return [];
    return [pragma === 'cipher_version' ? { cipher_version: 'fake' } : { [pragma]: 'Fake 1.2.3' }];
  }

  function guard() {
    if (!readable) throw new Error('Error code 26: file is not a database');
    refresh();
  }

  return {
    async exec(sql) {
      guard();
      db.exec(sql);
      persist();
    },
    async run(sql, params = []) {
      guard();
      db.prepare(sql).run(...(params as SqlValue[]));
      persist();
    },
    async all(sql, params = []) {
      const cipher = cipherVersion(sql);
      if (cipher) return cipher;
      guard();
      const rows = asExpo(() => db.prepare(sql).all(...(params as SqlValue[])) as Row[]);
      return rows.map((row) => ({ ...row }));
    },
    async close() {
      db.close();
      onClose();
    },
  };
}
