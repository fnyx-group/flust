import type { Database, Row } from '@/data/database';
import type { VideoFiles } from '@/data/storage-deps';
import { isKnownVideoVersion } from '@/domain/video';

// Runs at launch, only once the database has opened. A database that did not open says nothing
// about which videos exist, so it must never get here. The whole table is compared, with the rows
// that fail validation, so that an unreadable row never costs a video its file. A video of an unknown
// format version keeps its state: a newer flust may keep its file elsewhere. When the folder or the
// table cannot be read, nothing changes. A failure never keeps the app from opening.
export async function cleanUpVideos(db: Database, files: VideoFiles | null): Promise<void> {
  if (files === null) return;
  try {
    // The files are listed before the rows are read. A row is always saved before its file, so every
    // listed file that belongs to a video has its row by then.
    const names = await files.list();
    const rows = await db.all('SELECT id, format_version FROM video');
    const ids = new Set(rows.map((row) => row.id));
    await markMissing(db, rows, new Set(names)).catch(() => undefined);
    for (const name of names) {
      if (!ids.has(name)) await files.remove(name).catch(() => undefined);
    }
  } catch {
    // The next launch tries again.
  }
}

async function markMissing(
  db: Database,
  rows: readonly Row[],
  names: ReadonlySet<string>,
): Promise<void> {
  for (const { id, format_version: version } of rows) {
    if (typeof id !== 'string' || names.has(id) || !isKnownVideoVersion(Number(version))) continue;
    await db.run(
      "UPDATE video SET state = 'missing', chunks = NULL WHERE id = ? AND state <> 'missing'",
      [id],
    );
  }
}
