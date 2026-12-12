export type BackupCipher = {
  // The backup file: the header, then the content in encrypted chunks. Rejects with the code
  // 'derivation-failed' when Argon2id cannot run, such as for want of memory.
  seal(passphrase: string, plain: Uint8Array): Promise<Uint8Array>;
};
