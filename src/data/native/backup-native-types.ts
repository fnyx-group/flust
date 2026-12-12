// saved is false when the person closed the dialog: nothing was created. name is the one the
// folder's provider shows, which it may have numbered, or null when it shows none.
export type SaveOutcome =
  { readonly saved: false } | { readonly saved: true; readonly name: string | null };

export type BackupNative = {
  // The backup file: the header, then the content in encrypted chunks. Clears its own copy of
  // the content. Rejects with the code 'derivation-failed' when Argon2id cannot run, such as for
  // want of memory.
  seal(passphrase: string, plain: Uint8Array): Promise<Uint8Array>;
  // The system's "save as" dialog, which grants flust that one file and no folder, then the
  // write, read back and compared. Rejects when either fails, once the file is deleted.
  saveAs(name: string, file: Uint8Array): Promise<SaveOutcome>;
};
