import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { backupNative } from '@/data/native/backup-native';
import { confirmOwner } from '@/features/backup/backup-flow';
import { authenticate } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
import { useAnnounceNotice } from '@/features/lock/use-announce-notice';
import { useGoBack } from '@/features/navigation/use-go-back';
import {
  pickBackupFile,
  restoreFromFile,
  type PickOutcome,
  type RestoreOutcome,
} from '@/features/restore/restore-flow';
import { useSession } from '@/features/session/session-context';
import { useRestore } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { HintCard } from '@/ui/hint-card';
import { BackupIcon, FolderIcon, RestoreDataIcon, WarningIcon } from '@/ui/icons';
import { KeyboardScreen } from '@/ui/keyboard-screen';
import { PassphraseField } from '@/ui/passphrase-field';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type Notice =
  | Exclude<PickOutcome['kind'], 'picked' | 'cancelled'>
  | Exclude<RestoreOutcome['kind'], 'restored'>;

const NOTICES = {
  'not-confirmed': 'restore.notConfirmed',
  'not-a-backup': 'restore.notABackup',
  'too-new': 'restore.tooNew',
  'wrong-passphrase': 'restore.wrongPassphrase',
  'decryption-failed': 'restore.decryptionFailed',
  refused: 'restore.refused',
  failed: 'restore.failed',
} as const satisfies Record<Notice, string>;

// A backup replaces every piece of data, so from the settings the screen says so in red, the app
// lock asks first, and a sheet asks once more. From the onboarding there is nothing to lose yet.
// The file comes from the system's dialog; the whole of it is checked before anything changes
// (docs/decisions/0054-encrypted-backup.md).
export function RestoreScreen() {
  const styles = useStyles();
  const { t } = useTranslation();
  const { journey } = useSession();
  const replacing = journey !== null;
  const goBack = useGoBack(replacing ? '/data' : '/onboarding');
  const lock = useLock();
  const restore = useRestore();
  const [file, setFile] = useState<Uint8Array | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // State updates land one render later, so a second tap in the same frame still sees busy false.
  const started = useRef(false);
  const mounted = useRef(false);
  // Going back while the file is read or restored would hide how it ends.
  usePreventRemove(busy);
  // The live region reads the notice on Android only.
  useAnnounceNotice(notice === null ? null : t(NOTICES[notice]));

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function run<T>(task: () => Promise<T>): Promise<T | null> {
    if (started.current) return null;
    started.current = true;
    setBusy(true);
    setNotice(null);
    try {
      return await task();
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
            lockEnabled: replacing && lock.settings.enabled,
            security: () => lock.refreshSecurity(),
            authenticate: () =>
              lock.withSystemScreen(() =>
                authenticate({ prompt: t('lock.prompt'), cancel: t('lock.cancel') }),
              ),
          }),
        pick: () => lock.withFileDialog(() => backupNative.pickBackup(), null),
      }),
    );
    if (outcome === null || !mounted.current) return;
    if (outcome.kind === 'picked') setFile(outcome.file);
    else if (outcome.kind !== 'cancelled') setNotice(outcome.kind);
  }

  async function restoreFile() {
    if (file === null || passphrase.length === 0) return;
    const outcome = await run(() =>
      restoreFromFile(
        { open: (text, bytes) => backupNative.open(text, bytes), restore },
        passphrase,
        file,
      ),
    );
    // Once restored, StorageGate has taken every screen away and opens the restored data.
    if (outcome === null || outcome.kind === 'restored' || !mounted.current) return;
    setNotice(outcome.kind);
  }

  return (
    <KeyboardScreen
      header={
        <BackHeader
          backLabel={t('restore.back')}
          title={t('restore.title')}
          intro
          disabled={busy}
          onBack={goBack}
        />
      }
      contentContainerStyle={styles.content}
      footer={
        <View style={styles.footer}>
          {notice !== null && (
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
              {t(NOTICES[notice])}
            </Text>
          )}
          {file === null ? (
            <Button
              icon={FolderIcon}
              label={busy ? t('restore.reading') : t('restore.choose')}
              disabled={busy}
              onPress={() => void choose()}
            />
          ) : (
            <Button
              variant={replacing ? 'danger' : 'primary'}
              icon={RestoreDataIcon}
              label={busy ? t('restore.restoringButton') : t('restore.restore')}
              disabled={busy || passphrase.length === 0}
              onPress={() => (replacing ? setConfirming(true) : void restoreFile())}
            />
          )}
          <Button variant="plain" label={t('restore.cancel')} disabled={busy} onPress={goBack} />
        </View>
      }
    >
      <Text style={styles.what}>{t('restore.what')}</Text>
      {replacing && (
        <HintCard tone="danger" icon={WarningIcon}>
          {t('restore.replaces')}
        </HintCard>
      )}
      {file !== null && (
        <View style={styles.fields}>
          <HintCard tone="calm" icon={BackupIcon}>
            {t('restore.chosen')}
          </HintCard>
          <PassphraseField
            label={t('restore.passphrase')}
            value={passphrase}
            visible={visible}
            onChangeText={setPassphrase}
          />
          <Button
            variant="secondary"
            label={visible ? t('restore.hide') : t('restore.show')}
            onPress={() => setVisible(!visible)}
          />
          <Button
            variant="plain"
            label={t('restore.another')}
            disabled={busy}
            onPress={() => void choose()}
          />
        </View>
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
    </KeyboardScreen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.l,
    paddingBottom: spacing.xl,
  },
  what: {
    ...typography.paragraph,
    color: colors.text,
  },
  fields: {
    gap: spacing.m,
  },
  notice: {
    ...typography.body,
    textAlign: 'center',
    color: colors.text,
  },
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
