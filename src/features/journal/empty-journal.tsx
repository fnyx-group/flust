import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button } from '@/ui/button';
import { WriteIcon } from '@/ui/icons';
import { spacing } from '@/ui/theme';
import { Title } from '@/ui/title';

export function EmptyJournal({ onWrite }: { onWrite: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <Title type="heading" centered>
        {t('journal.empty.title')}
      </Title>
      <View style={styles.action}>
        <Button
          variant="secondary"
          icon={WriteIcon}
          label={t('journal.empty.action')}
          onPress={onWrite}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.s,
  },
  action: {
    paddingTop: spacing.l,
  },
});
