import { isDay, isOffset } from '@/domain/journal';
import { err, ok, type Result } from '@/domain/result';
import { isTimestamp, type Timestamp } from '@/domain/time';

declare const videoIdBrand: unique symbol;
declare const videoKeyBrand: unique symbol;

// 16 random bytes, as 32 lowercase hex characters. It is also the name of the video's file.
export type VideoId = string & { readonly [videoIdBrand]: true };

// 32 random bytes, as 64 lowercase hex characters.
export type VideoKey = string & { readonly [videoKeyBrand]: true };

// New videos are written with this version. VideoFormat.kt holds the same number, and a test
// compares the two.
export const CURRENT_VIDEO_VERSION = 1;

const MAX_STORED_VERSION = 255;

const VIDEO_STATES = ['recording', 'complete', 'interrupted', 'damaged', 'missing'] as const;

export type VideoState = (typeof VIDEO_STATES)[number];

// `day` and `offset` are those of the start of the recording, as for a note. `chunks` is the number
// of good chunks of an interrupted video, and null in any other state.
export type Video = {
  readonly id: VideoId;
  readonly day: number;
  readonly createdAt: Timestamp;
  readonly offset: number;
  readonly version: number;
  readonly state: VideoState;
  readonly durationMs: number | null;
  readonly sizeBytes: number | null;
  readonly chunks: number | null;
};

export type VideoWithKey = Video & { readonly key: VideoKey };

export type StoredVideo = { readonly [K in keyof Video]: unknown };

// A video of a newer flust is still listed, but only a known version can be opened.
export function isKnownVideoVersion(version: number): boolean {
  return Number.isInteger(version) && version >= 1 && version <= CURRENT_VIDEO_VERSION;
}

export function isVideoId(value: unknown): value is VideoId {
  return typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);
}

export function isVideoKey(value: unknown): value is VideoKey {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

export function parseVideo(stored: StoredVideo): Result<Video, 'invalid-video'> {
  const { id, day, createdAt, offset, version, state, durationMs, sizeBytes, chunks } = stored;
  if (
    !isVideoId(id) ||
    !isDay(day) ||
    !isTimestamp(createdAt) ||
    !isOffset(offset) ||
    !isStoredVersion(version) ||
    !isState(state) ||
    !isCountOrNull(durationMs, 0) ||
    !isCountOrNull(sizeBytes, 1) ||
    !isCountOrNull(chunks, 1) ||
    (state === 'interrupted') !== (chunks !== null) ||
    ((state === 'complete' || state === 'interrupted') && sizeBytes === null)
  ) {
    return err('invalid-video');
  }
  return ok({ id, day, createdAt, offset, version, state, durationMs, sizeBytes, chunks });
}

function isStoredVersion(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_STORED_VERSION
  );
}

function isState(value: unknown): value is VideoState {
  return VIDEO_STATES.some((state) => state === value);
}

function isCountOrNull(value: unknown, min: number): value is number | null {
  return (
    value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= min)
  );
}
