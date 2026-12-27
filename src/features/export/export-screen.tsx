import { usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Text, View, type ScrollViewInstance } from 'react-native';
import { useTranslation } from 'react-i18next';

import { fileDialogs } from '@/data/native/file-dialogs';
import { exportFileName } from '@/domain/backup';
import { confirmOwner } from '@/features/backup/backup-flow';
import { makeExport, type ExportOutcome } from '@/features/export/export-flow';
import { authenticate } from '@/features/lock/local-auth';
import { useLock } from '@/features/lock/lock-context';
import { useAnnounceNotice } from '@/features/lock/use-announce-notice';
import { useGoBack } from '@/features/navigation/use-go-back';
import { useRouter } from '@/features/navigation/use-router';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { useStorage } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { HintCard } from '@/ui/hint-card';
import {
  BackupIcon,
  ExportIcon,
  JournalIcon,
  RanksIcon,
  ReasonsIcon,
  ShareIcon,
  UnlockedIcon,
} from '@/ui/icons';
import { IconFlower } from '@/ui/icon-flower';
import { MessageScreen } from '@/ui/message-screen';
import { MoreBelow, useMoreBelow } from '@/ui/more-below';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { TextRow } from '@/ui/text-row';
import { spacing, typography } from '@/ui/theme';
import { useNotice } from '@/ui/use-notice';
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
  const router = useRouter();
  const goBack = useGoBack('/data');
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
  const noticeText = notice === null ? null : t(NOTICES[notice]);
  useAnnounceNotice(noticeText);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { more, watch } = useMoreBelow();
  const showEnd = useCallback((show: boolean) => {
    if (show) scrollRef.current?.scrollToEnd({ animated: false });
  }, []);
  const places = useNotice(noticeText, showEnd);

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
        drawing={(size) => <IconFlower petals={7} icon={ExportIcon} size={size} />}
        actions={<Button label={t('export.saved.done')} onPress={goBack} />}
      />
    );
  }

  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('export.back')}
        title={t('export.title')}
        intro
        disabled={saving}
        onBack={goBack}
      />
      <ScrollView
        ref={scrollRef}
        {...watch}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.what}>{t('export.what')}</Text>
        {/* First, so that it shows without a scroll. With the largest text on a small screen, only its
        first words do: the sheet says it again. */}
        <HintCard tone="caution" icon={UnlockedIcon} title={t('export.clear')}>
          {t('export.warning')}
        </HintCard>
        <View style={styles.section}>
          <SectionLabel color={colors.text}>{t('export.holdsLabel')}</SectionLabel>
          <RowGroup>
            <TextRow icon={RanksIcon} checked>
              {t('export.holds.journey')}
            </TextRow>
            <TextRow icon={JournalIcon} checked>
              {t('export.holds.journal')}
            </TextRow>
            <TextRow icon={ReasonsIcon} checked>
              {t('export.holds.profile')}
            </TextRow>
          </RowGroup>
        </View>
        <RowGroup>
          <NavRow
            label={t('export.newPhone')}
            subtitle={t('export.newPhoneHint')}
            icon={BackupIcon}
            disabled={saving}
            onPress={() => router.push('/backup')}
          />
        </RowGroup>
        {places.inContent}
      </ScrollView>
      <View style={styles.footer}>
        <MoreBelow shown={more} />
        {places.inFooter}
        <Button
          icon={ShareIcon}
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

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  section: {
    gap: spacing.m,
  },
  what: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
