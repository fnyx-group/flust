import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button } from '@/ui/button';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

export function EmptyJournal({ onWrite }: { onWrite: () => void }) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('journal.empty.title')}</Text>
      <View style={styles.action}>
        <Button variant="secondary" label={t('journal.empty.action')} onPress={onWrite} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.s,
  },
  title: {
    ...typography.row,
    textAlign: 'center',
    color: colors.text,
  },
  action: {
    paddingTop: spacing.l,
  },
}));
