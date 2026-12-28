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
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { useRestore } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { HintCard } from '@/ui/hint-card';
import { BackupIcon, CheckIcon, FolderIcon, RestoreDataIcon, WarningIcon } from '@/ui/icons';
import { KeyboardScreen, useFollowedScroll } from '@/ui/keyboard-screen';
import { NavRow } from '@/ui/nav-row';
import { MoreBelow, useMoreBelow } from '@/ui/more-below';
import { PassphraseField } from '@/ui/passphrase-field';
import { ScreenTitle } from '@/ui/screen-title';
import { radii, spacing, typography } from '@/ui/theme';
import { useNotice } from '@/ui/use-notice';
import { useRoomForCancel } from '@/ui/use-room-for-cancel';
import { makeStyles, useTheme } from '@/ui/theme-context';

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
  const { colors } = useTheme();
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
  const follow = useFollowedScroll(useReduceMotion() !== false);
  // The live region reads the notice on Android only.
  const noticeText = notice === null ? null : t(NOTICES[notice]);
  useAnnounceNotice(noticeText);
  const places = useNotice(noticeText, follow.holdEnd);
  const { more, watch } = useMoreBelow();
  const roomForCancel = useRoomForCancel();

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
      header={<BackHeader backLabel={t('restore.back')} disabled={busy} onBack={goBack} />}
      follow={follow}
      watch={watch}
      contentContainerStyle={styles.content}
      footer={
        <View style={styles.footer}>
          <MoreBelow shown={more} />
          {places.inFooter}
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
          {roomForCancel && (
            <Button variant="plain" label={t('restore.cancel')} disabled={busy} onPress={goBack} />
          )}
        </View>
      }
    >
      {/* The title scrolls, so that the keyboard leaves room for the field at any text size. */}
      <ScreenTitle>{t('restore.title')}</ScreenTitle>
      {file !== null && (
        <>
          <View>
            <View style={styles.file}>
              <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <BackupIcon color={colors.text} />
              </View>
              <Text style={styles.chosen}>{t('restore.chosen')}</Text>
              <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                <CheckIcon color={colors.text} />
              </View>
            </View>
            <View style={styles.another}>
              <NavRow
                label={t('restore.another')}
                icon={FolderIcon}
                disabled={busy}
                onPress={() => void choose()}
              />
            </View>
          </View>
          <PassphraseField
            label={t('restore.passphrase')}
            value={passphrase}
            visible={visible}
            toggle={{
              label: visible ? t('restore.hide') : t('restore.show'),
              onPress: () => setVisible(!visible),
            }}
            onChangeText={setPassphrase}
          />
        </>
      )}
      {replacing && (
        <HintCard tone="danger" icon={WarningIcon}>
          {t('restore.replaces')}
        </HintCard>
      )}
      {places.inContent}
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
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.rowGap,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.accentSurface,
  },
  chosen: {
    ...typography.cardTitle,
    flex: 1,
    color: colors.text,
  },
  another: {
    borderBottomWidth: 1,
    borderColor: colors.separator,
  },
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
