import type { Storage } from '@/data/open-storage';
import {
  BACKUP_NAME,
  BACKUP_TEMP_NAME,
  DATABASE_NAME,
  type StorageDeps,
  type VideoFiles,
} from '@/data/storage-deps';
import { err, ok, type Result } from '@/domain/result';

export type ResetStorageError = 'reset-failed';

type ResetDeps = Pick<
  StorageDeps,
  'files' | 'keyStore' | 'videoFiles' | 'stopRecorder' | 'stopPlayer'
>;

// A recorder or a player that never answers must not keep the data from being erased.
export const STOP_TIMEOUT_MS = 3000;

// Deletes all it can: a step that fails never keeps the next ones from running. It is reported at
// the end, so that the person can try again.
//
// The backup goes before the database, which would otherwise be restored from it on next launch.
// The database key follows: without it, a file that stays can never be read. The video files go
// last, and the next launch deletes any written later.
//
// `storage` is the open storage, or null when it never opened. A failure to stop the recorder or
// the player, or to close storage, is not reported: what counts is that the files are gone.
export async function resetStorage(
  deps: ResetDeps,
  storage: Pick<Storage, 'close'> | null,
): Promise<Result<void, ResetStorageError>> {
  const stopped = await stopVideo(deps);
  await succeeds(async () => storage?.close());
  const deleted = [
    await succeeds(() => deps.files.remove(BACKUP_TEMP_NAME)),
    await succeeds(() => deps.files.remove(BACKUP_NAME)),
    await succeeds(() => deps.files.remove(DATABASE_NAME)),
    await succeeds(() => deps.keyStore.remove()),
  ];
  let videosGone = await removeVideoFiles(deps.videoFiles);
  if (!stopped) {
    await stopVideo(deps);
    videosGone = await removeVideoFiles(deps.videoFiles);
  }
  return videosGone && deleted.every(Boolean) ? ok(undefined) : err('reset-failed');
}

async function succeeds(step: () => Promise<void>): Promise<boolean> {
  try {
    await step();
    return true;
  } catch {
    return false;
  }
}

async function stopVideo({ stopRecorder, stopPlayer }: ResetDeps): Promise<boolean> {
  const stopped = await Promise.all([stops(stopRecorder), stops(stopPlayer)]);
  return stopped.every(Boolean);
}

async function stops(stop: (() => Promise<void>) | undefined): Promise<boolean> {
  if (stop === undefined) return true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), STOP_TIMEOUT_MS);
  });
  try {
    return await Promise.race([stop().then(() => true), late]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// One file that stays does not keep the others. The folder is read again at the end: only an empty
// one counts as erased.
async function removeVideoFiles(files: VideoFiles | null): Promise<boolean> {
  if (files === null) return true;
  try {
    for (const name of await files.list()) await files.remove(name).catch(() => undefined);
    return (await files.list()).length === 0;
  } catch {
    return false;
  }
}
