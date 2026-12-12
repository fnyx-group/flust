import type { BackupCipher } from '@/data/native/backup-cipher-types';

// Android has its own backup-cipher.android.ts. iOS has no Argon2id yet, so it has no backup
// (docs/decisions/0054-encrypted-backup.md).
export const backupCipher: BackupCipher | null = null;
