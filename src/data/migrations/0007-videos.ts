import type { Migration } from '@/data/migrations/migration';

// One row per video, saved with its key before the recording starts. The id is also the name of the
// video's file. The day, the time and the offset are those of the start of the recording, kept as
// for a note. The size is that of the stored file. The duration stays unknown when a crash cut the
// recording short. Only an interrupted video counts its good chunks. The format version can be one
// that this build does not know.
export const videos: Migration = {
  version: 7,
  async up(tx) {
    await tx.exec(`
      CREATE TABLE video (
        id TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 32 AND id NOT GLOB '*[^0-9a-f]*'),
        local_day INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        utc_offset INTEGER NOT NULL CHECK (utc_offset BETWEEN -1080 AND 1080),
        format_version INTEGER NOT NULL CHECK (format_version BETWEEN 1 AND 255),
        encryption_key TEXT NOT NULL
          CHECK (length(encryption_key) = 64 AND encryption_key NOT GLOB '*[^0-9a-f]*'),
        state TEXT NOT NULL
          CHECK (state IN ('recording', 'complete', 'interrupted', 'damaged', 'missing')),
        duration_ms INTEGER CHECK (duration_ms >= 0),
        size_bytes INTEGER CHECK (size_bytes > 0),
        chunks INTEGER CHECK (chunks > 0),
        CHECK ((state = 'interrupted') = (chunks IS NOT NULL)),
        CHECK (state NOT IN ('complete', 'interrupted') OR size_bytes IS NOT NULL)
      ) STRICT;
      CREATE INDEX video_by_day ON video (local_day DESC, created_at DESC, id DESC);
    `);
  },
};
