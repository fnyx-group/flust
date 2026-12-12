import { Redirect, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { backupNative } from '@/data/native/backup-native';
import { confirmOwner } from '@/features/backup/backup-flow';
import { authenticate } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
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
import { IconTile } from '@/ui/icon-tile';
import { DocumentIcon } from '@/ui/icons/document-icon';
import { TrashIcon } from '@/ui/icons/trash-icon';
import { KeyboardScreen } from '@/ui/keyboard-screen';
import { PassphraseField } from '@/ui/passphrase-field';
import { colors, radii, spacing, tint, tintAlpha, typography } from '@/ui/theme';

type Notice =
  | Exclude<PickOutcome['kind'], 'picked' | 'cancelled'>
  | Exclude<RestoreOutcome['kind'], 'restored'>;

const NOTICES = {
  'not-confirmed': 'restore.notConfirmed',
  'not-a-backup': 'restore.notABackup',
  'too-new': 'restore.tooNew',
  'unknown-file': 'restore.unknownFile',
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
  const { t } = useTranslation();
  const { journey } = useSession();
  const replacing = journey !== null;
  const goBack = useGoBack(replacing ? '/settings' : '/onboarding');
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
    const native = backupNative;
    if (native === null) return;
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
        pick: () => lock.withSystemScreen(() => native.pickBackup()),
      }),
    );
    if (outcome === null || !mounted.current) return;
    if (outcome.kind === 'picked') setFile(outcome.file);
    else if (outcome.kind !== 'cancelled') setNotice(outcome.kind);
  }

  async function restoreFile() {
    const native = backupNative;
    if (native === null || file === null || passphrase.length === 0) return;
    const outcome = await run(() =>
      restoreFromFile(
        { open: (text, bytes) => native.open(text, bytes), restore },
        passphrase,
        file,
      ),
    );
    // Once restored, StorageGate has taken every screen away and opens the restored data.
    if (outcome === null || outcome.kind === 'restored' || !mounted.current) return;
    setNotice(outcome.kind);
  }

  // Where there is no Argon2id yet, iOS for now, no link opens a screen that cannot restore.
  if (backupNative === null) return <Redirect href={replacing ? '/settings' : '/onboarding'} />;

  return (
    <KeyboardScreen
      header={
        <BackHeader
          backLabel={t('restore.back')}
          title={t('restore.title')}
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
              label={busy ? t('restore.reading') : t('restore.choose')}
              disabled={busy}
              onPress={() => void choose()}
            />
          ) : (
            <Button
              variant={replacing ? 'danger' : 'primary'}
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
        <View style={[styles.card, styles.danger]}>
          <IconTile icon={TrashIcon} color={colors.danger} />
          <Text style={styles.warning}>{t('restore.replaces')}</Text>
        </View>
      )}
      {file !== null && (
        <View style={styles.fields}>
          <View style={styles.chosen}>
            <IconTile icon={DocumentIcon} color={colors.accent} />
            <Text style={styles.chosenText}>{t('restore.chosen')}</Text>
          </View>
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

const styles = StyleSheet.create({
  content: {
    gap: spacing.l,
    paddingBottom: spacing.xl,
  },
  what: {
    ...typography.paragraph,
    color: colors.text,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
  },
  danger: {
    borderWidth: 1.5,
    borderColor: tint(colors.danger, tintAlpha.border),
  },
  warning: {
    ...typography.paragraph,
    flex: 1,
    fontFamily: typography.quote.fontFamily,
    color: colors.text,
  },
  fields: {
    gap: spacing.m,
  },
  chosen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
  },
  chosenText: {
    ...typography.paragraph,
    flex: 1,
    color: colors.text,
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
});
