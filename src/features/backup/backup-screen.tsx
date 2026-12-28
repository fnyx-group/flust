import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View, type TextInputInstance } from 'react-native';
import { useTranslation } from 'react-i18next';

import { backupNative } from '@/data/native/backup-native';
import {
  backupFileName,
  checkPassphrase,
  MIN_PASSPHRASE_LENGTH,
  passphraseLength,
} from '@/domain/backup';
import { confirmOwner, makeBackup, type BackupOutcome } from '@/features/backup/backup-flow';
import { authenticate } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
import { useAnnounceNotice } from '@/features/lock/use-announce-notice';
import { useGoBack } from '@/features/navigation/use-go-back';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { useStorage } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { HintCard } from '@/ui/hint-card';
import { IconFlower } from '@/ui/icon-flower';
import { BackupIcon, DownloadIcon, PassphraseIcon } from '@/ui/icons';
import { KeyboardScreen, useFollowedScroll } from '@/ui/keyboard-screen';
import { MessageScreen } from '@/ui/message-screen';
import { MoreBelow, useMoreBelow } from '@/ui/more-below';
import { PassphraseField } from '@/ui/passphrase-field';
import { ScreenTitle } from '@/ui/screen-title';
import { spacing, typography } from '@/ui/theme';
import { useNotice } from '@/ui/use-notice';
import { useRoomForCancel } from '@/ui/use-room-for-cancel';
import { makeStyles } from '@/ui/theme-context';

type Notice = Exclude<BackupOutcome['kind'], 'saved' | 'cancelled'> | null;

const NOTICES = {
  'not-confirmed': 'backup.notConfirmed',
  'encryption-failed': 'backup.encryptionFailed',
  failed: 'backup.failed',
  'left-unchecked': 'backup.leftUnchecked',
} as const satisfies Record<Exclude<Notice, null>, string>;

type Saved = { readonly fileName: string | null };

// The passphrase is the only way into the file, so the screen says first that it cannot be
// recovered, then asks for it twice. The app lock, when on, asks first, and the system's "save as"
// dialog gives the place of the file (docs/decisions/0054-encrypted-backup.md).
export function BackupScreen() {
  const styles = useStyles();
  const { t } = useTranslation();
  const goBack = useGoBack('/data');
  const storage = useStorage();
  const lock = useLock();
  const [passphrase, setPassphrase] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  // State updates land one render later, so a second tap in the same frame still sees saving false.
  const started = useRef(false);
  const mounted = useRef(false);
  const confirmationField = useRef<TextInputInstance>(null);
  // The file is still written when the screen goes during the key derivation, and nothing would
  // say so: going back waits until it is done.
  usePreventRemove(saving);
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

  const check = checkPassphrase(passphrase, confirmation);
  const missing = MIN_PASSPHRASE_LENGTH - passphraseLength(passphrase);
  const showDifferent =
    check === 'different' && passphraseLength(confirmation) >= passphraseLength(passphrase);
  const different = t('backup.different');
  // Both fields show or hide together, to be compared.
  const toggle = {
    label: visible ? t('backup.hide') : t('backup.show'),
    onPress: () => setVisible(!visible),
  };

  // Android reads the line through its live region; iOS has no live regions.
  useEffect(() => {
    if (showDifferent && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(different);
    }
  }, [showDifferent, different]);

  async function save() {
    if (check !== 'ok' || started.current) return;
    started.current = true;
    setSaving(true);
    setNotice(null);
    const outcome = await makeBackup(
      {
        confirmOwner: () =>
          confirmOwner({
            lockEnabled: lock.settings.enabled,
            security: () => lock.refreshSecurity(),
            authenticate: () =>
              lock.withSystemScreen(() =>
                authenticate({ prompt: t('lock.prompt'), cancel: t('lock.cancel') }),
              ),
          }),
        snapshot: () => storage.backup.snapshot(Date.now()),
        seal: (text, plain) => backupNative.seal(text, plain),
        saveAs: (name, file) =>
          lock.withFileDialog(() => backupNative.saveAs(name, file, 'backup'), { saved: false }),
        fileName: () => backupFileName(new Date()),
      },
      passphrase,
    );
    started.current = false;
    if (!mounted.current) return;
    setSaving(false);
    if (outcome.kind === 'saved') {
      setPassphrase('');
      setConfirmation('');
      setSaved({ fileName: outcome.fileName });
    } else if (outcome.kind !== 'cancelled') {
      setNotice(outcome.kind);
    }
  }

  if (saved !== null) {
    const where =
      saved.fileName === null
        ? t('backup.saved.unnamed')
        : t('backup.saved.file', { name: saved.fileName });
    return (
      <MessageScreen
        title={t('backup.saved.title')}
        paragraphs={[where]}
        drawing={(size) => <IconFlower petals={7} icon={BackupIcon} size={size} />}
        actions={<Button label={t('backup.saved.done')} onPress={goBack} />}
      />
    );
  }

  return (
    <KeyboardScreen
      header={<BackHeader backLabel={t('backup.back')} disabled={saving} onBack={goBack} />}
      follow={follow}
      watch={watch}
      contentContainerStyle={styles.content}
      footer={
        <View style={styles.footer}>
          <MoreBelow shown={more} />
          {places.inFooter}
          <Button
            icon={DownloadIcon}
            label={saving ? t('backup.saving') : t('backup.save')}
            disabled={check !== 'ok' || saving}
            onPress={() => void save()}
          />
          {roomForCancel && (
            <Button variant="plain" label={t('backup.cancel')} disabled={saving} onPress={goBack} />
          )}
        </View>
      }
    >
      {/* The title scrolls, so that the keyboard leaves room for a field at any text size. */}
      <View style={styles.intro}>
        <ScreenTitle>{t('backup.title')}</ScreenTitle>
        <Text style={styles.what}>{t('backup.what')}</Text>
      </View>
      <HintCard tone="caution" icon={PassphraseIcon} title={t('backup.keep')}>
        {t('backup.noRecovery')}
      </HintCard>
      <View style={styles.fields}>
        <PassphraseField
          label={t('backup.passphrase')}
          value={passphrase}
          visible={visible}
          toggle={toggle}
          accessibilityHint={t('backup.rule')}
          onChangeText={setPassphrase}
          onNext={() => confirmationField.current?.focus()}
        />
        <PassphraseField
          ref={confirmationField}
          label={t('backup.confirmation')}
          value={confirmation}
          visible={visible}
          toggle={toggle}
          onChangeText={setConfirmation}
        />
        <Text style={styles.rule}>
          {passphrase.length > 0 && missing > 0
            ? t('backup.missing', { count: missing })
            : t('backup.rule')}
        </Text>
        {showDifferent && (
          <Text accessibilityLiveRegion="polite" style={styles.rule}>
            {different}
          </Text>
        )}
      </View>
      {places.inContent}
    </KeyboardScreen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  intro: {
    gap: spacing.s,
  },
  what: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  fields: {
    gap: spacing.l,
  },
  rule: {
    ...typography.body,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
