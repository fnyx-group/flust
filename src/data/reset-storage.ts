import type { Storage } from '@/data/open-storage';
import {
  BACKUP_NAME,
  BACKUP_TEMP_NAME,
  DATABASE_NAME,
  type StorageDeps,
  type VideoFiles,
} from '@/data/storage-deps';
import { err, ok, type Result } from '@/domain/result';
import { createEraseSteps, succeedsInTime, type EraseSteps } from '@/lib/erase-steps';

export type ResetStorageError = 'reset-failed';

type ResetDeps = Pick<
  StorageDeps,
  'files' | 'keyStore' | 'videoFiles' | 'stopRecorder' | 'stopPlayer'
>;

// Deletes all it can: a step that fails or is late never keeps the next ones from running. It is
// reported at the end, so that the person can try again.
//
// The backup goes before the database, which would otherwise be restored from it on next launch.
// The database key follows: without it, a file that stays can never be read. It goes even when it
// cannot be read, or a damaged file would keep flust from ever starting as new. The video files go
// last, and the next launch deletes any written later.
//
// `storage` is the open storage, or null when it never opened. A failure to stop the recorder or
// the player, or to close storage, is not reported: what counts is that the files are gone.
export async function resetStorage(
  deps: ResetDeps,
  storage: Pick<Storage, 'close'> | null,
  steps: EraseSteps = createEraseSteps(),
): Promise<Result<void, ResetStorageError>> {
  const stopped = await stopVideo(deps);
  await succeedsInTime(() => storage?.close());
  const deleted = [
    await steps.run(() => deps.files.remove(BACKUP_TEMP_NAME)),
    await steps.run(() => deps.files.remove(BACKUP_NAME)),
    await steps.run(() => deps.files.remove(DATABASE_NAME)),
    await steps.run(() => deps.keyStore.remove({ confirmedErase: true })),
  ];
  let videosGone = await removeVideoFiles(deps.videoFiles, steps);
  if (!stopped) {
    await stopVideo(deps);
    videosGone = await removeVideoFiles(deps.videoFiles, steps);
  }
  const gone = videosGone && deleted.every(Boolean) && !steps.unfinished();
  return gone ? ok(undefined) : err('reset-failed');
}

async function stopVideo({ stopRecorder, stopPlayer }: ResetDeps): Promise<boolean> {
  const stopped = await Promise.all([
    succeedsInTime(() => stopRecorder?.()),
    succeedsInTime(() => stopPlayer?.()),
  ]);
  return stopped.every(Boolean);
}

// One file that stays does not keep the others. The folder is read again at the end: only an empty
// one counts as erased.
async function removeVideoFiles(files: VideoFiles | null, steps: EraseSteps): Promise<boolean> {
  if (files === null) return true;
  const names = await listVideoFiles(files, steps);
  if (names === null) return false;
  for (const name of names) await steps.run(() => files.remove(name));
  return (await listVideoFiles(files, steps))?.length === 0;
}

async function listVideoFiles(
  files: VideoFiles,
  steps: EraseSteps,
): Promise<readonly string[] | null> {
  let names: readonly string[] | null = null;
  const listed = await steps.run(async () => {
    names = await files.list();
  });
  return listed ? names : null;
}
