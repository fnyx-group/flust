import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button } from '@/ui/button';
import { WriteIcon } from '@/ui/icons';
import { JOURNAL_LOOP } from '@/ui/loop';
import { LoopRoom } from '@/ui/loop-room';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { Title } from '@/ui/title';

// The size of the mock-up.
const LOOP_SIZE = 178;

// The text scrolls when large text needs more than the room above the button, which stays on
// screen. The drawing over it gets smaller, then goes away, where the text needs the room.
export function EmptyJournal({ onWrite }: { onWrite: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <ScrollView titled style={styles.scroll} contentContainerStyle={styles.content}>
        <LoopRoom loop={JOURNAL_LOOP} color={colors.wave} size={LOOP_SIZE} />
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
