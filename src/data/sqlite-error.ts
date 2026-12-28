import type { Row } from '@/data/database';

const CORRUPT = 11;
const NOT_A_DATABASE = 26;

// Busy, locked, out of memory, read only, interrupted, input or output, full, cannot open: the
// phone could not answer this time, which says nothing about what the file holds.
// SQLite's own words for each come with it, since expo-sqlite gives nothing else of an error of
// execAsync, which the migrations and the transactions use.
const PASSING = new Map([
  [5, 'database is locked'],
  [6, 'database table is locked'],
  [7, 'out of memory'],
  [8, 'attempt to write a readonly database'],
  [9, 'interrupted'],
  [10, 'disk I/O error'],
  [13, 'database or disk is full'],
  [14, 'unable to open database file'],
]);

// Whether SQLite says that the file itself is damaged, or that the key does not open it. Only that
// may lead to an erase: any other error, known or not, may pass.
export function saysDamaged(error: unknown): boolean {
  const code = errorCode(error);
  return code === CORRUPT || code === NOT_A_DATABASE;
}

export function mayPass(error: unknown): boolean {
  const code = errorCode(error);
  if (code !== null) return PASSING.has(code);
  const message = messageOf(error).trim();
  return [...PASSING.values()].some((words) => message.endsWith(words));
}

export type CheckVerdict = 'sound' | 'damaged' | 'unknown';

// What the first row of quick_check says. A page that the phone could not read gives a row too,
// which is no proof of damage: "unable to get the page. error code=10" for a page of a table, and
// "failed to get page 34", without a code, for one of a long text or of the free list. A page that
// SQLCipher could not decrypt gives the same row, or error code 1.
export function checkVerdict(row: unknown): CheckVerdict {
  if (typeof row !== 'string') return 'unknown';
  if (row === 'ok') return 'sound';
  if (/failed to get page \d+/.test(row)) return 'unknown';
  const code = primaryCode(row, /unable to get the page\. error code=(\d+)/);
  return code === null || code === CORRUPT || code === NOT_A_DATABASE ? 'damaged' : 'unknown';
}

// What the rows of cipher_integrity_check say. It reads every page from the file again, and tells
// one that was read but fails its seal from one that the phone could not read, or had no memory
// for. Nothing else does: after a read that fails, SQLCipher tries to decrypt what it did not get,
// and then answers every read as if the file were damaged.
export function failsItsSeal(rows: readonly Row[]): boolean {
  return (
    rows.length > 0 &&
    rows.every(({ cipher_integrity_check: said }) => /^HMAC verification failed/.test(String(said)))
  );
}

// expo-sqlite gives SQLite's code in its message only, "Error code 11: database disk image is
// malformed".
function errorCode(error: unknown): number | null {
  return primaryCode(messageOf(error), /\bError code (\d+)\b/);
}

// An extended code keeps the primary one in its low byte.
function primaryCode(message: string, pattern: RegExp): number | null {
  const code = pattern.exec(message)?.[1];
  return code === undefined ? null : Number(code) & 0xff;
}

function messageOf(error: unknown): string {
  if (typeof error !== 'object' || error === null || !('message' in error)) return '';
  return typeof error.message === 'string' ? error.message : '';
}
