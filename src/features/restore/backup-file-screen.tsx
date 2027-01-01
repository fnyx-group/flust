import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAnnounceNotice } from '@/features/lock/use-announce-notice';
import type { BackupFile } from '@/features/restore/use-backup-file';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { KeyboardScreen, useFollowedScroll } from '@/ui/keyboard-screen';
import { MoreBelow, useMoreBelow } from '@/ui/more-below';
import { NavRow } from '@/ui/nav-row';
import { PassphraseField } from '@/ui/passphrase-field';
import { RowGroup } from '@/ui/row-group';
import { ScreenTitle } from '@/ui/screen-title';
import { TextRow } from '@/ui/text-row';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useNotice } from '@/ui/use-notice';
import { useRoomForCancel } from '@/ui/use-room-for-cancel';

type BackupFileScreenProps = {
  backup: BackupFile;
  title: string;
  // A line under the title.
  intro?: string;
  notice: string | null;
  // Takes the place of the button that chooses the file, once there is one.
  action: ReactNode;
  // Under the field.
  children?: ReactNode;
  onBack: () => void;
};

// What the restore and the check of a backup have in common: the file from the system's dialog, then
// its passphrase, over the button that goes on.
export function BackupFileScreen({
  backup,
  title,
  intro,
  notice,
  action,
  children,
  onBack,
}: BackupFileScreenProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const { file, passphrase, busy } = backup;
  const [visible, setVisible] = useState(false);
  const follow = useFollowedScroll(useReduceMotion() !== false);
  // The live region reads the notice on Android only.
  useAnnounceNotice(notice);
  const places = useNotice(notice, follow.holdEnd);
  const { more, watch } = useMoreBelow();
  const roomForCancel = useRoomForCancel();

  return (
    <KeyboardScreen
      header={<BackHeader backLabel={t('restore.back')} disabled={busy} onBack={onBack} />}
      follow={follow}
      watch={watch}
      contentContainerStyle={styles.content}
      footer={
        <View style={styles.footer}>
          <MoreBelow shown={more} />
          {places.inFooter}
          {file === null ? (
            <Button
              label={busy ? t('restore.reading') : t('restore.choose')}
              disabled={busy}
              onPress={() => void backup.choose()}
            />
          ) : (
            action
          )}
          {roomForCancel && (
            <Button variant="plain" label={t('restore.cancel')} disabled={busy} onPress={onBack} />
          )}
        </View>
      }
    >
      {/* The title scrolls, so that the keyboard leaves room for the field at any text size. */}
      <View style={styles.intro}>
        <ScreenTitle>{title}</ScreenTitle>
        {intro !== undefined && <Text style={styles.what}>{intro}</Text>}
      </View>
      {file !== null && (
        <>
          <RowGroup>
            <TextRow>{t('restore.chosen')}</TextRow>
            <NavRow
              label={t('restore.another')}
              disabled={busy}
              onPress={() => void backup.choose()}
            />
          </RowGroup>
          <PassphraseField
            label={t('restore.passphrase')}
            value={passphrase}
            visible={visible}
            toggle={{
              label: visible ? t('restore.hide') : t('restore.show'),
              onPress: () => setVisible(!visible),
            }}
            onChangeText={backup.setPassphrase}
          />
        </>
      )}
      {children}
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
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
