import { isRecord, parseJson } from '@/data/json-codec';
import {
  DEFAULT_LOCK_SETTINGS,
  isLockDelay,
  type Attempts,
  type LockSettings,
  type SavedAttempts,
} from '@/domain/lock';
import { isTimestamp, MS_PER_HOUR } from '@/domain/time';

export function encodeLockSettings(settings: LockSettings): string {
  return JSON.stringify(settings);
}

// An unreadable value keeps the lock on when it says so: only a clear "enabled: false" turns it
// off, so damage never opens the app without asking.
export function decodeLockSettings(text: string | null): LockSettings {
  const value = parseJson(text);
  if (!isRecord(value)) return text === null ? DEFAULT_LOCK_SETTINGS : lockedDefault();
  return {
    enabled: value.enabled !== false,
    delay: isLockDelay(value.delay) ? value.delay : DEFAULT_LOCK_SETTINGS.delay,
  };
}

function lockedDefault(): LockSettings {
  return { ...DEFAULT_LOCK_SETTINGS, enabled: true };
}

// The iOS clock counts fractions of a millisecond, which the wait is rounded up from: only whole
// numbers read back.
export function encodeAttempts(saved: SavedAttempts): string {
  const { failures, waitMs } = saved.attempts;
  return JSON.stringify({ failures, waitMs: Math.ceil(waitMs), savedAt: saved.savedAt });
}

// The value lives in the encrypted database and cannot be edited from outside, so damage is a
// bug: it reads as no attempts rather than locking the person out.
export function decodeAttempts(text: string | null): SavedAttempts | null {
  const value = parseJson(text);
  if (!isRecord(value)) return null;
  const { failures, waitMs, savedAt } = value;
  if (!isCount(failures) || !isCount(waitMs) || waitMs > MS_PER_HOUR) return null;
  if (!isTimestamp(savedAt)) return null;
  const attempts: Attempts = { failures, waitMs };
  return { attempts, savedAt };
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}
