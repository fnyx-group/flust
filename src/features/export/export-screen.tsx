import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { fileDialogs } from '@/data/native/file-dialogs';
import { exportFileName } from '@/domain/backup';
import { confirmOwner } from '@/features/backup/backup-flow';
import { makeExport, type ExportOutcome } from '@/features/export/export-flow';
import { authenticate } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
import { useAnnounceNotice } from '@/features/lock/use-announce-notice';
import { useGoBack } from '@/features/navigation/use-go-back';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { useStorage } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { IconTile } from '@/ui/icon-tile';
import { ExternalIcon } from '@/ui/icons/external-icon';
import { MessageScreen } from '@/ui/message-screen';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { radii, spacing, tint, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type Notice = Exclude<ExportOutcome['kind'], 'saved' | 'cancelled'> | null;

const NOTICES = {
  'not-confirmed': 'export.notConfirmed',
  'read-failed': 'export.readFailed',
  failed: 'export.failed',
  'left-unchecked': 'export.leftUnchecked',
} as const;

type Saved = { readonly fileName: string | null };

// Far longer than the sheet's fade.
const SHEET_GONE_MS = 1500;

// The export is the one copy flust makes in clear, so the screen says first what that means, a
// sheet asks once more, then the app lock, when on, asks before the system's "save as" dialog
// gives the place of the file (docs/decisions/0055-readable-export.md).
export function ExportScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const goBack = useGoBack('/settings');
  const storage = useStorage();
  const lock = useLock();
  const [confirming, setConfirming] = useState(false);
  const saveOnDismiss = useRef(false);
  const sheetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  // State updates land one render later, so a second tap in the same frame still sees saving false.
  const started = useRef(false);
  const mounted = useRef(false);
  // Going back while the file is written would hide how it ends.
  usePreventRemove(saving);
  // The live region reads the notice on Android only.
  useAnnounceNotice(notice === null ? null : t(NOTICES[notice]));

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (sheetTimer.current !== null) clearTimeout(sheetTimer.current);
    };
  }, []);

  // Started once only, by the sheet's dismissal, unless the time it takes at most ran out first.
  function saveAfterSheet() {
    stopSheetTimer();
    if (!saveOnDismiss.current || !mounted.current) return;
    saveOnDismiss.current = false;
    void save();
  }

  // Nothing was written: the screen says the export failed, and the person can try again.
  function giveUpOnSheet() {
    sheetTimer.current = null;
    if (!saveOnDismiss.current || !mounted.current) return;
    saveOnDismiss.current = false;
    setSaving(false);
    setNotice('failed');
  }

  // Each confirmation has its own wait for its sheet: an older one never ends a newer one.
  function stopSheetTimer() {
    if (sheetTimer.current !== null) clearTimeout(sheetTimer.current);
    sheetTimer.current = null;
  }

  async function save() {
    if (started.current) return;
    started.current = true;
    setSaving(true);
    setNotice(null);
    // However it ends, even by a rejection outside the flow, the buttons and going back come back,
    // and a rejection says the export failed.
    try {
      const outcome = await makeExport({
        confirmOwner: () =>
          confirmOwner({
            lockEnabled: lock.settings.enabled,
            security: () => lock.refreshSecurity(),
            authenticate: () =>
              lock.withSystemScreen(() =>
                authenticate({ prompt: t('lock.prompt'), cancel: t('lock.cancel') }),
              ),
          }),
        read: () => storage.backup.read(Date.now()),
        document: { t, language: i18n.resolvedLanguage ?? i18n.language, offsetAt: deviceOffsetAt },
        saveAs: (name, file) =>
          lock.withFileDialog(() => fileDialogs.saveAs(name, file, 'export'), { saved: false }),
        fileName: () => exportFileName(new Date()),
      });
      if (!mounted.current) return;
      if (outcome.kind === 'saved') setSaved({ fileName: outcome.fileName });
      else if (outcome.kind !== 'cancelled') setNotice(outcome.kind);
    } catch {
      if (mounted.current) setNotice('failed');
    } finally {
      started.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  if (saved !== null) {
    const where =
      saved.fileName === null
        ? t('export.saved.unnamed')
        : t('export.saved.file', { name: saved.fileName });
    return (
      <MessageScreen
        title={t('export.saved.title')}
        paragraphs={[where, t('export.saved.keep')]}
        actions={<Button label={t('export.saved.done')} onPress={goBack} />}
      />
    );
  }

  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('export.back')}
        title={t('export.title')}
        disabled={saving}
        onBack={goBack}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.what}>{t('export.what')}</Text>
        <View style={styles.card}>
          <IconTile icon={ExternalIcon} color={colors.gold} />
          <Text style={styles.warning}>{t('export.warning')}</Text>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        {notice !== null && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
            {t(NOTICES[notice])}
          </Text>
        )}
        <Button
          label={saving ? t('export.exporting') : t('export.export')}
          disabled={saving}
          onPress={() => setConfirming(true)}
        />
        <Button variant="plain" label={t('export.cancel')} disabled={saving} onPress={goBack} />
      </View>
      <ConfirmSheet
        visible={confirming}
        title={t('export.confirm.title')}
        message={t('export.confirm.message')}
        cancelLabel={t('export.confirm.cancel')}
        confirmLabel={t('export.confirm.export')}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          // iOS shows its dialog only once the sheet is gone, so the save starts then. Until it
          // does, the screen already counts as saving: its buttons and going back wait.
          if (Platform.OS === 'ios') {
            saveOnDismiss.current = true;
            setSaving(true);
            setNotice(null);
            // Should the sheet never say it is gone, the screen says the export failed rather than
            // show the dialog over a sheet still there: the person can try again.
            stopSheetTimer();
            sheetTimer.current = setTimeout(giveUpOnSheet, SHEET_GONE_MS);
          } else void save();
        }}
        onDismissed={saveAfterSheet}
      />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, tints }) => ({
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
    borderWidth: 1.5,
    borderColor: tint(colors.gold, tints.border),
  },
  warning: {
    ...typography.paragraph,
    flex: 1,
    fontFamily: typography.quote.fontFamily,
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
}));
