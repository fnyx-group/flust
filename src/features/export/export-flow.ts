import type { BackupSnapshot } from '@/data/backup-repository';
import { saveFailureOf, type SaveFailure } from '@/data/native/native-error';
import type { Result } from '@/domain/result';
import type { SavedExport } from '@/features/export/save-export';
import { buildExport, encodeExport, type ExportDeps } from '@/features/export/export-document';

export type ExportOutcome =
  // The name is null when the folder's provider does not show it.
  | { readonly kind: 'saved'; readonly fileName: string | null }
  // The person closed the save dialog: nothing was created.
  | { readonly kind: 'cancelled' }
  // The lock is on and the phone's own check did not pass.
  | { readonly kind: 'not-confirmed' }
  // flust locked before the dialog could open, or on Android was left before the file was written,
  // locked or about to be: nothing was.
  | { readonly kind: 'locked' }
  // The same, but the empty file that the dialog of Android created may be left.
  | { readonly kind: 'empty-file-left' }
  // The data could not be read: no dialog opened, and nothing was written.
  | { readonly kind: 'read-failed' }
  // The file could not be written as it should: it has been deleted, or on iOS it may still be in
  // the chosen folder, in clear.
  | { readonly kind: SaveFailure };

export type ExportFlowDeps = {
  confirmOwner(): Promise<boolean>;
  read(): Promise<Result<BackupSnapshot, unknown>>;
  document: ExportDeps;
  saveAs(name: string, file: Uint8Array): Promise<SavedExport>;
  fileName(): string;
};

// The person has read the warning and confirmed it before this runs. The file is made before the
// save dialog opens, so the dialog creates a file only once there is something to put in it, and
// flust keeps no copy of its own. The bytes are cleared once written; the strings JavaScript made
// on the way stay until it collects them.
export async function makeExport(deps: ExportFlowDeps): Promise<ExportOutcome> {
  if (!(await deps.confirmOwner())) return { kind: 'not-confirmed' };
  const snapshot = await deps.read();
  if (!snapshot.ok) return { kind: 'read-failed' };
  let file: Uint8Array;
  try {
    file = encodeExport(buildExport(snapshot.value, deps.document));
  } catch {
    return { kind: 'read-failed' };
  }
  try {
    const saved = await deps.saveAs(deps.fileName(), file);
    if (saved === 'locked' || saved === 'empty-file-left') return { kind: saved };
    return saved.saved ? { kind: 'saved', fileName: saved.name } : { kind: 'cancelled' };
  } catch (error) {
    return { kind: saveFailureOf(error) };
  } finally {
    file.fill(0);
  }
}
