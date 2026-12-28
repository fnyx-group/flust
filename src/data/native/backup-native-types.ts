// saved is false when the person closed the dialog: nothing was created. name is the one the
// folder's provider shows, which it may have numbered, or null when it shows none.
export type SaveOutcome =
  { readonly saved: false } | { readonly saved: true; readonly name: string | null };

// An encrypted backup, or the readable export: the kind gives the type of the file.
export type SavedKind = 'backup' | 'export';

// The system's dialogs, on Android and iOS (docs/decisions/0055-readable-export.md).
export type FileDialogs = {
  // The system's "save as" dialog, which grants flust no folder, then the write, read back and
  // compared. Rejects when either fails, once the file is deleted, or on iOS with the code
  // 'left-unchecked' when the file could not be checked, and may still be there, or on Android with
  // 'older-file-lost' when the write had begun over an older file.
  saveAs(name: string, file: Uint8Array, kind: SavedKind): Promise<SaveOutcome>;
  // Android only. The dialog of saveAs alone, for the export: false when the person closed it.
  chooseExport(name: string): Promise<boolean>;
  // Writes to the place chosen, as saveAs does once its dialog has closed.
  writeExport(file: Uint8Array): Promise<SaveOutcome>;
  // Gives the place chosen up: the empty document of the dialog is deleted, and an older file is left
  // as it was. False when an empty document may be left.
  discardExport(): Promise<boolean>;
  // The system's "open" dialog, which grants flust that one file, read whole. Null when the
  // person closed it. Rejects with the code 'too-large' for a file over MAX_BACKUP_BYTES, and
  // on Android with 'out-of-memory' when there is not enough to read it.
  pickBackup(): Promise<Uint8Array | null>;
};

// The dialogs and the backup's own cryptography, which needs an Argon2id.
export type BackupNative = FileDialogs & {
  // The backup file: the header, then the content in encrypted chunks. Clears its own copy of
  // the content. Rejects with the code 'derivation-failed' when Argon2id cannot run, such as for
  // want of memory.
  seal(passphrase: string, plain: Uint8Array): Promise<Uint8Array>;
  // The decrypted content, once every chunk of the file checked out. Rejects with the code
  // 'unknown-version', 'not-a-backup', 'wrong-passphrase-or-damaged' or 'derivation-failed'.
  open(passphrase: string, file: Uint8Array): Promise<Uint8Array>;
};
