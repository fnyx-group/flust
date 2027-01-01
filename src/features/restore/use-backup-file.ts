import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { backupNative } from '@/data/native/backup-native';
import { confirmOwner } from '@/features/backup/backup-flow';
import { authenticate } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
import {
  pickBackupFile,
  type BackupFailure,
  type PickOutcome,
} from '@/features/restore/restore-flow';

export type BackupFileNotice = Exclude<PickOutcome['kind'], 'picked' | 'cancelled'> | BackupFailure;

export type BackupFile = ReturnType<typeof useBackupFile>;

// The chosen file and its passphrase, and the one task that runs at a time on them, whether flust
// restores the backup or only checks it. `asksOwner` is whether the phone's own check comes before
// the dialog.
export function useBackupFile(asksOwner: boolean) {
  const { t } = useTranslation();
  const lock = useLock();
  const [file, setFile] = useState<Uint8Array | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<BackupFileNotice | null>(null);
  // State updates land one render later, so a second tap in the same frame still sees busy false.
  const started = useRef(false);
  const mounted = useRef(false);
  // Going back while the file is read, restored or checked would hide how it ends.
  usePreventRemove(busy);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Null when another task runs, or when the screen went before the end.
  async function run<T>(task: () => Promise<T>): Promise<T | null> {
    if (started.current) return null;
    started.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const outcome = await task();
      return mounted.current ? outcome : null;
    } finally {
      started.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function choose() {
    const outcome = await run(() =>
      pickBackupFile({
        confirmOwner: () =>
          confirmOwner({
            lockEnabled: asksOwner && lock.settings.enabled,
            security: () => lock.refreshSecurity(),
            authenticate: () =>
              lock.withSystemScreen(() =>
                authenticate({ prompt: t('lock.prompt'), cancel: t('lock.cancel') }),
              ),
          }),
        pick: () => lock.withFileDialog(() => backupNative.pickBackup()),
      }),
    );
    if (outcome === null) return;
    if (outcome.kind === 'picked') setFile(outcome.file);
    else if (outcome.kind !== 'cancelled') setNotice(outcome.kind);
  }

  function forget() {
    setFile(null);
    setPassphrase('');
  }

  return { file, passphrase, setPassphrase, busy, notice, setNotice, run, choose, forget };
}
