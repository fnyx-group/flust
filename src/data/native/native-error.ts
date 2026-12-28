// The code a native module rejects with, such as 'too-large', or null for an error without one.
export function codeOf(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('code' in error)) return null;
  return typeof error.code === 'string' ? error.code : null;
}

// How a save that the system's dialog had started ended. 'left-unchecked': the file could not be read
// back, on iOS, and may still be there. 'older-file-lost': the write failed on Android after it had
// begun over a file that was not known to be new, so an older one is gone.
export type SaveFailure = 'left-unchecked' | 'older-file-lost' | 'failed';

export function saveFailureOf(error: unknown): SaveFailure {
  const code = codeOf(error);
  return code === 'left-unchecked' || code === 'older-file-lost' ? code : 'failed';
}
