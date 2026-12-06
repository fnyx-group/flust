import type { Database, Executor, Row } from '@/data/database';
import { attempt, type StorageError } from '@/data/storage-error';
import type { VideoFiles } from '@/data/storage-deps';
import { toHex, type RandomBytes } from '@/data/storage-key';
import { err, ok, type Result } from '@/domain/result';
import type { Timestamp } from '@/domain/time';
import {
  CURRENT_VIDEO_VERSION,
  isKnownVideoVersion,
  isVideoKey,
  parseVideo,
  type Video,
  type VideoId,
  type VideoState,
  type VideoWithKey,
} from '@/domain/video';

// The local day and the UTC offset when the recording starts.
export type VideoOrigin = { readonly day: number; readonly at: Timestamp; readonly offset: number };

// The duration is null when a crash cut the recording short before it was known.
export type RecordedVideo = { readonly durationMs: number | null; readonly sizeBytes: number };

type MarkError = StorageError | 'not-found' | 'unknown-version';

export type VideoRepository = {
  // Saves the row and its new key. The recording starts only once this succeeds.
  create(origin: VideoOrigin): Promise<Result<VideoWithKey, StorageError>>;
  // The three marks refuse a video of an unknown format version, which cannot be checked.
  //
  // These two end a recording: 'not-found' when the video is not being recorded any more.
  markComplete(id: VideoId, video: RecordedVideo): Promise<Result<void, MarkError>>;
  markInterrupted(
    id: VideoId,
    video: RecordedVideo & { readonly chunks: number },
  ): Promise<Result<void, MarkError>>;
  // A video whose file is missing stays missing: 'not-found' too.
  markDamaged(id: VideoId): Promise<Result<void, MarkError>>;
  // The latest local day first, without the keys. Rows that fail validation are left out. A video
  // of an unknown format version is listed.
  list(): Promise<Result<readonly Video[], StorageError>>;
  // The video with its key, to open it. Null when it does not exist or fails validation. An unknown
  // format version is refused without its key: that video is not damaged.
  get(id: VideoId): Promise<Result<VideoWithKey | null, StorageError | 'unknown-version'>>;
  // The row goes first, and its key with it, then the file. A file that stays cannot be read any
  // more, and the next launch deletes it. Removing a video that no longer exists succeeds.
  remove(id: VideoId): Promise<Result<void, StorageError>>;
};

const ID_BYTES = 16;
const KEY_BYTES = 32;

const COLUMNS =
  'id, local_day, created_at, utc_offset, format_version, state, duration_ms, size_bytes, chunks';

export function createVideoRepository(
  db: Database,
  randomBytes: RandomBytes,
  files: VideoFiles | null,
): VideoRepository {
  return {
    create: (origin) =>
      attempt(async () => {
        const id = toHex(await randomBytes(ID_BYTES));
        const key = toHex(await randomBytes(KEY_BYTES));
        return ok(await db.transaction((tx) => insert(tx, id, key, origin)));
      }),

    markComplete: (id, { durationMs, sizeBytes }) =>
      mark(db, id, ['recording'], {
        state: 'complete',
        durationMs,
        sizeBytes,
        chunks: null,
      }),

    markInterrupted: (id, { durationMs, sizeBytes, chunks }) =>
      mark(db, id, ['recording'], { state: 'interrupted', durationMs, sizeBytes, chunks }),

    markDamaged: (id) =>
      mark(db, id, ['recording', 'complete', 'interrupted', 'damaged'], {
        state: 'damaged',
        chunks: null,
      }),

    list: () =>
      attempt(async () => {
        const rows = await db.all(
          `SELECT ${COLUMNS} FROM video ORDER BY local_day DESC, created_at DESC, id DESC`,
        );
        return ok(rows.flatMap((row) => toVideo(row) ?? []));
      }),

    get: (id) =>
      attempt(async () => {
        const video = await select(db, id);
        if (video !== null && !isKnownVideoVersion(video.version)) return err('unknown-version');
        return ok(video);
      }),

    remove: (id) =>
      attempt(async () => {
        await db.run('DELETE FROM video WHERE id = ?', [id]);
        await files?.remove(id).catch(() => undefined);
        return ok(undefined);
      }),
  };
}

// A row that cannot be read back rolls the write back: without its key, a video could never be
// opened.
async function insert(
  tx: Executor,
  id: string,
  key: string,
  origin: VideoOrigin,
): Promise<VideoWithKey> {
  await tx.run(
    `INSERT INTO video
       (id, local_day, created_at, utc_offset, format_version, encryption_key, state)
     VALUES (?, ?, ?, ?, ?, ?, 'recording')`,
    [id, origin.day, origin.at, origin.offset, CURRENT_VIDEO_VERSION, key],
  );
  const saved = await select(tx, id);
  if (saved === null || saved.key !== key) throw new Error('The new video cannot be read back.');
  return saved;
}

type Change = {
  readonly state: VideoState;
  readonly durationMs?: number | null;
  readonly sizeBytes?: number;
  readonly chunks: number | null;
};

function mark(
  db: Database,
  id: VideoId,
  from: readonly VideoState[],
  { state, durationMs = null, sizeBytes, chunks }: Change,
): Promise<Result<void, MarkError>> {
  return attempt(() =>
    db.transaction(async (tx) => {
      const rows = await tx.all('SELECT state, format_version FROM video WHERE id = ?', [id]);
      const row = rows[0];
      if (!from.some((allowed) => allowed === row?.state)) return err('not-found');
      if (!isKnownVideoVersion(Number(row?.format_version))) return err('unknown-version');
      await tx.run(
        `UPDATE video SET state = ?, chunks = ?, duration_ms = coalesce(?, duration_ms),
           size_bytes = coalesce(?, size_bytes) WHERE id = ?`,
        [state, chunks, durationMs, sizeBytes ?? null, id],
      );
      return ok(undefined);
    }),
  );
}

async function select(db: Executor, id: string): Promise<VideoWithKey | null> {
  const rows = await db.all(`SELECT ${COLUMNS}, encryption_key FROM video WHERE id = ?`, [id]);
  const row = rows[0];
  if (row === undefined) return null;
  const video = toVideo(row);
  const key = row.encryption_key;
  return video !== null && isVideoKey(key) ? { ...video, key } : null;
}

function toVideo(row: Row): Video | null {
  const parsed = parseVideo({
    id: row.id,
    day: row.local_day,
    createdAt: row.created_at,
    offset: row.utc_offset,
    version: row.format_version,
    state: row.state,
    durationMs: row.duration_ms,
    sizeBytes: row.size_bytes,
    chunks: row.chunks,
  });
  return parsed.ok ? parsed.value : null;
}
