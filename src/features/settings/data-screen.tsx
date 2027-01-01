import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useGoBack } from '@/features/navigation/use-go-back';
import { useRouter } from '@/features/navigation/use-router';
import { BackHeader } from '@/ui/back-header';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// The copies of the data, and what erases it, on a group of its own.
export function DataScreen() {
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('settings.back')} title={t('settings.data.row')} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <RowGroup>
          <NavRow
            label={t('settings.backup')}
            subtitle={t('settings.data.backup')}
            onPress={() => router.push('/backup')}
          />
          <NavRow
            label={t('settings.restore')}
            subtitle={t('settings.data.restore')}
            onPress={() => router.push('/restore')}
          />
          <NavRow
            label={t('settings.checkBackup')}
            subtitle={t('settings.data.checkBackup')}
            onPress={() => router.push('/check-backup')}
          />
          <NavRow
            label={t('settings.export')}
            subtitle={t('settings.data.export')}
            onPress={() => router.push('/export')}
          />
        </RowGroup>
        <Text style={styles.note}>{t('settings.data.newPhone')}</Text>
        <RowGroup>
          <NavRow
            label={t('settings.erase')}
            destructive
            accessibilityHint={t('settings.eraseHint')}
            onPress={() => router.push('/erase')}
          />
        </RowGroup>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  note: {
    ...typography.paragraphSmall,
    color: colors.textSecondary,
  },
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.l,
  },
}));
