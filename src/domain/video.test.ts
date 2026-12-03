import fs from 'node:fs';
import path from 'node:path';

import {
  CURRENT_VIDEO_VERSION,
  isKnownVideoVersion,
  isVideoId,
  isVideoKey,
  parseVideo,
  type StoredVideo,
} from '@/domain/video';
import { err, ok } from '@/domain/result';

const stored: StoredVideo = {
  id: 'a0'.repeat(16),
  day: 20_000,
  createdAt: 1000,
  offset: 60,
  version: 1,
  state: 'complete',
  durationMs: 5000,
  sizeBytes: 100,
  chunks: null,
};

describe('parseVideo', () => {
  it.each([
    ['a whole video', {}],
    ['a whole video of unknown duration', { durationMs: null }],
    ['an interrupted video', { state: 'interrupted', chunks: 3 }],
    ['a video being recorded', { state: 'recording', durationMs: null, sizeBytes: null }],
    ['a video of a newer format', { version: 255 }],
  ])('accepts %s', (_, changes) => {
    expect(parseVideo({ ...stored, ...changes })).toEqual(ok({ ...stored, ...changes }));
  });

  it.each([
    ['an id that is not hex', { id: 'zz'.repeat(16) }],
    ['a day that is not a number', { day: '1' }],
    ['a negative time', { createdAt: -1 }],
    ['an offset beyond 18 hours', { offset: 1081 }],
    ['a version of 0', { version: 0 }],
    ['a version over one byte', { version: 256 }],
    ['a version that is not whole', { version: 1.5 }],
    ['an unknown state', { state: 'playing' }],
    ['a negative duration', { durationMs: -1 }],
    ['an empty file', { sizeBytes: 0 }],
    ['a whole video without a size', { sizeBytes: null }],
    ['an interrupted video without its chunks', { state: 'interrupted' }],
    ['a whole video with chunks', { chunks: 2 }],
    ['a chunk count that is not whole', { state: 'interrupted', chunks: 1.5 }],
  ])('refuses %s', (_, changes) => {
    expect(parseVideo({ ...stored, ...changes })).toEqual(err('invalid-video'));
  });
});

describe('video ids and keys', () => {
  it.each([null, 5, '', 'A0'.repeat(16), 'a0'.repeat(15), `${'a0'.repeat(16)}/`])(
    'refuse %p',
    (value) => {
      expect(isVideoId(value)).toBe(false);
      expect(isVideoKey(value)).toBe(false);
    },
  );
});

describe('the format version', () => {
  it.each([0, -1, 1.5, CURRENT_VIDEO_VERSION + 1, 255])('does not know %p', (version) => {
    expect(isKnownVideoVersion(version)).toBe(false);
  });

  it('knows the current one', () => {
    expect(isKnownVideoVersion(CURRENT_VIDEO_VERSION)).toBe(true);
  });

  it('is the same in JavaScript and in Kotlin', () => {
    const kotlin = fs.readFileSync(
      path.join(
        __dirname,
        '../../modules/flust-video/android/src/main/java/org/fnyxgroup/flust/video/VideoFormat.kt',
      ),
      'utf8',
    );
    const version = /const val CURRENT_VERSION = (\d+)/.exec(kotlin)?.[1];
    expect(Number(version)).toBe(CURRENT_VIDEO_VERSION);
  });
});
