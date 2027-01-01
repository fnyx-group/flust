import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { backupNative } from '@/data/native/backup-native';
import type { CheckedBackup } from '@/data/restore-database';
import { utcToLocal } from '@/domain/local-time';
import { useGoBack } from '@/features/navigation/use-go-back';
import { BackupFileScreen } from '@/features/restore/backup-file-screen';
import { checkFile } from '@/features/restore/restore-flow';
import { useBackupFile, type BackupFileNotice } from '@/features/restore/use-backup-file';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { formatFullDate } from '@/features/shared/time-picker/format';
import { useCheckBackup } from '@/features/storage/storage-context';
import { Button } from '@/ui/button';
import { MessageScreen } from '@/ui/message-screen';

// The words of the restore where they hold for a check too. Nothing could have been changed here, so
// no line says that nothing was.
const NOTICES = {
  'not-confirmed': 'backupCheck.notConfirmed',
  locked: 'backupCheck.locked',
  'not-a-backup': 'restore.notABackup',
  'too-new': 'restore.tooNew',
  'wrong-passphrase': 'backupCheck.wrongPassphrase',
  'decryption-failed': 'restore.decryptionFailed',
  'out-of-memory': 'restore.outOfMemory',
  refused: 'backupCheck.refused',
  failed: 'backupCheck.failed',
} as const satisfies Record<BackupFileNotice, string>;

// Opens a backup and does what a restore does before it replaces the data, then stops: the person
// learns that the file and the passphrase they kept are good while they still have their data
// (docs/decisions/0054-encrypted-backup.md). The app lock asks first, as for a restore.
export function CheckScreen() {
  const { t, i18n } = useTranslation();
  const goBack = useGoBack('/data');
  const check = useCheckBackup();
  const backup = useBackupFile(true);
  const [checked, setChecked] = useState<CheckedBackup | null>(null);
  const { file, passphrase, busy, notice } = backup;

  async function checkBackup() {
    if (file === null || passphrase.length === 0) return;
    const outcome = await backup.run(() =>
      checkFile({ open: (text, bytes) => backupNative.open(text, bytes), check }, passphrase, file),
    );
    if (outcome === null) return;
    if (outcome.kind === 'checked') {
      backup.forget();
      setChecked({ createdAt: outcome.createdAt });
    } else {
      backup.setNotice(outcome.kind);
    }
  }

  if (checked !== null) {
    const { createdAt } = checked;
    const paragraphs = [t('backupCheck.checked.opens')];
    if (createdAt !== null) {
      const date = formatFullDate(i18n.language, utcToLocal(createdAt, deviceOffsetAt));
      paragraphs.push(t('backupCheck.checked.date', { date }));
    }
    return (
      <MessageScreen
        title={t('backupCheck.checked.title')}
        paragraphs={paragraphs}
        actions={<Button label={t('backupCheck.checked.done')} onPress={goBack} />}
      />
    );
  }

  return (
    <BackupFileScreen
      backup={backup}
      title={t('backupCheck.title')}
      intro={t('backupCheck.what')}
      notice={notice === null ? null : t(NOTICES[notice])}
      action={
        <Button
          label={busy ? t('backupCheck.checking') : t('backupCheck.check')}
          disabled={busy || passphrase.length === 0}
          onPress={() => void checkBackup()}
        />
      }
      onBack={goBack}
    />
  );
}
