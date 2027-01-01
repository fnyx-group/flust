import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { backupNative } from '@/data/native/backup-native';
import { useGoBack } from '@/features/navigation/use-go-back';
import { BackupFileScreen } from '@/features/restore/backup-file-screen';
import { restoreFromFile } from '@/features/restore/restore-flow';
import { useBackupFile, type BackupFileNotice } from '@/features/restore/use-backup-file';
import { useSession } from '@/features/session/session-context';
import { useRestore } from '@/features/storage/storage-context';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { HintCard } from '@/ui/hint-card';
import { WarningIcon } from '@/ui/icons';

const NOTICES = {
  'not-confirmed': 'restore.notConfirmed',
  locked: 'restore.locked',
  'not-a-backup': 'restore.notABackup',
  'too-new': 'restore.tooNew',
  'wrong-passphrase': 'restore.wrongPassphrase',
  'decryption-failed': 'restore.decryptionFailed',
  'out-of-memory': 'restore.outOfMemory',
  refused: 'restore.refused',
  failed: 'restore.failed',
} as const satisfies Record<BackupFileNotice, string>;

// A backup replaces every piece of data, so from the settings the screen says so in red, the app
// lock asks first, and a sheet asks once more. From the onboarding there is nothing to lose yet.
// The file comes from the system's dialog; the whole of it is checked before anything changes
// (docs/decisions/0054-encrypted-backup.md).
export function RestoreScreen() {
  const { t } = useTranslation();
  const { journey } = useSession();
  const replacing = journey !== null;
  const goBack = useGoBack(replacing ? '/data' : '/onboarding');
  const restore = useRestore();
  const backup = useBackupFile(replacing);
  const [confirming, setConfirming] = useState(false);
  const { file, passphrase, busy, notice } = backup;

  async function restoreFile() {
    if (file === null || passphrase.length === 0) return;
    const outcome = await backup.run(() =>
      restoreFromFile(
        { open: (text, bytes) => backupNative.open(text, bytes), restore },
        passphrase,
        file,
      ),
    );
    // Once restored, StorageGate has taken every screen away and opens the restored data.
    if (outcome === null || outcome.kind === 'restored') return;
    backup.setNotice(outcome.kind);
  }

  return (
    <BackupFileScreen
      backup={backup}
      title={t('restore.title')}
      notice={notice === null ? null : t(NOTICES[notice])}
      action={
        <Button
          variant={replacing ? 'danger' : 'primary'}
          label={busy ? t('restore.restoringButton') : t('restore.restore')}
          disabled={busy || passphrase.length === 0}
          onPress={() => (replacing ? setConfirming(true) : void restoreFile())}
        />
      }
      onBack={goBack}
    >
      {replacing && (
        <HintCard tone="danger" icon={WarningIcon}>
          {t('restore.replaces')}
        </HintCard>
      )}
      <ConfirmSheet
        visible={confirming}
        title={t('restore.confirm.title')}
        message={t('restore.confirm.message')}
        cancelLabel={t('restore.confirm.cancel')}
        confirmLabel={t('restore.confirm.restore')}
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void restoreFile();
        }}
      />
    </BackupFileScreen>
  );
}
