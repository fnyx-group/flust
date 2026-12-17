import type { BackupNative } from '@/data/native/backup-native-types';

// Android has its own backup-native.android.ts. iOS has the dialogs (file-dialogs.ts) but no
// Argon2id yet, so it has no backup (docs/decisions/0054-encrypted-backup.md).
export const backupNative: BackupNative | null = null;
