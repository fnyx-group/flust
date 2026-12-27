import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button } from '@/ui/button';
import { WriteIcon } from '@/ui/icons';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { Title } from '@/ui/title';

// The text scrolls when large text needs more than the room above the button, which stays on
// screen.
export function EmptyJournal({ onWrite }: { onWrite: () => void }) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <ScrollView titled style={styles.scroll} contentContainerStyle={styles.content}>
        <Title type="emptyTitle" centered>
          {t('journal.empty.title')}
        </Title>
        <Text style={styles.text}>{t('journal.empty.text')}</Text>
      </ScrollView>
      <Button icon={WriteIcon} label={t('journal.empty.action')} onPress={onWrite} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    flex: 1,
    gap: spacing.l,
    paddingBottom: spacing.s,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing.s,
    paddingVertical: spacing.m,
  },
  text: {
    ...typography.paragraph,
    // Two balanced lines, as in the mock-up, on a wide screen too.
    maxWidth: 270,
    alignSelf: 'center',
    textAlign: 'center',
    color: colors.textSecondary,
  },
}));
