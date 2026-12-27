import { useTranslation } from 'react-i18next';

import { useGoBack } from '@/features/navigation/use-go-back';
import { useRouter } from '@/features/navigation/use-router';
import { BackHeader } from '@/ui/back-header';
import { HintCard } from '@/ui/hint-card';
import { BackupIcon, ExportIcon, LockIcon, RestoreIcon, TrashIcon } from '@/ui/icons';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// The copies of the data, and what erases it, on a group of its own.
export function DataScreen() {
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('settings.back')} title={t('settings.data.title')} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <RowGroup>
          <NavRow
            label={t('settings.backup')}
            subtitle={t('settings.data.backup')}
            icon={BackupIcon}
            onPress={() => router.push('/backup')}
          />
          <NavRow
            label={t('settings.restore')}
            subtitle={t('settings.data.restore')}
            icon={RestoreIcon}
            onPress={() => router.push('/restore')}
          />
          <NavRow
            label={t('settings.export')}
            subtitle={t('settings.data.export')}
            icon={ExportIcon}
            onPress={() => router.push('/export')}
          />
        </RowGroup>
        <HintCard tone="calm" icon={LockIcon}>
          {t('settings.data.newPhone')}
        </HintCard>
        <RowGroup>
          <NavRow
            label={t('settings.erase')}
            icon={TrashIcon}
            destructive
            accessibilityHint={t('settings.eraseHint')}
            onPress={() => router.push('/erase')}
          />
        </RowGroup>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.l,
  },
}));
