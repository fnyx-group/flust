import {
  BACKUP_SETTINGS,
  BACKUP_TABLES,
  SNAPSHOT_FORMAT,
  type BackupSnapshot,
} from '@/data/backup-repository';
import type { SqlValue } from '@/data/database';
import { err, ok, type Result } from '@/domain/result';

// 'too-new' when a later flust wrote it: an update can read it. 'not-a-backup' for anything else
// that does not have the shape of a snapshot.
export type SnapshotError = 'not-a-backup' | 'too-new';

type Rows = readonly Readonly<Record<string, SqlValue>>[];

// Reads the decrypted content of a backup. Only its shape is checked here: the restore checks the
// columns against the schema, then that the app can read every row back.
export function parseSnapshot(
  plain: Uint8Array,
  latestSchema: number,
): Result<BackupSnapshot, SnapshotError> {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
  } catch {
    return err('not-a-backup');
  }
  if (!isRecord(value)) return err('not-a-backup');
  const { format, schemaVersion, createdAt, tables, settings } = value;
  if (!isPositiveInteger(format) || !isPositiveInteger(schemaVersion)) return err('not-a-backup');
  if (format > SNAPSHOT_FORMAT || schemaVersion > latestSchema) return err('too-new');
  if (format !== SNAPSHOT_FORMAT) return err('not-a-backup');
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) return err('not-a-backup');
  const parsedTables = parseTables(tables);
  const parsedSettings = parseSettings(settings);
  if (parsedTables === null || parsedSettings === null) return err('not-a-backup');
  return ok({
    format: SNAPSHOT_FORMAT,
    schemaVersion,
    createdAt,
    tables: parsedTables,
    settings: parsedSettings,
  });
}

// A table this flust does not back up comes with a schema it does not know, which the version
// already refused: here it means the file is not one of ours.
function parseTables(value: unknown): Record<string, Rows> | null {
  if (!isRecord(value)) return null;
  const tables: Record<string, Rows> = {};
  for (const [table, rows] of Object.entries(value)) {
    if (!(BACKUP_TABLES as readonly string[]).includes(table) || !Array.isArray(rows)) return null;
    const parsed: Readonly<Record<string, SqlValue>>[] = [];
    for (const row of rows) {
      if (!isRecord(row) || !Object.values(row).every(isSqlValue)) return null;
      parsed.push(row as Readonly<Record<string, SqlValue>>);
    }
    tables[table] = parsed;
  }
  return tables;
}

// A setting a later flust added, with no change of schema, is left out: this one would not read
// it anyway.
function parseSettings(value: unknown): Record<string, string> | null {
  if (!isRecord(value)) return null;
  const settings: Record<string, string> = {};
  for (const [key, setting] of Object.entries(value)) {
    if (typeof setting !== 'string') return null;
    if ((BACKUP_SETTINGS as readonly string[]).includes(key)) settings[key] = setting;
  }
  return settings;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isSqlValue(value: unknown): value is SqlValue {
  return (
    value === null ||
    typeof value === 'string' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}
