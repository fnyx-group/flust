import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { NightScreen } from '@/features/appearance/night-screen';
import { HeldWave } from '@/features/emergency/held-wave';
import { useRouter } from '@/features/navigation/use-router';
import { Button } from '@/ui/button';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { Title } from '@/ui/title';

// After "I held on". The visit is already saved when it opens, and nothing here depends on it. It
// only says what the person has just said: flust does not know whether the urge is over.
export function HeldScreen() {
  return (
    <NightScreen>
      <Held />
    </NightScreen>
  );
}

function Held() {
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  return (
    <Screen bottomInset>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
      >
        <Title type="welcomeTitle" centered>
          {t('emergency.calm.held')}
        </Title>
        <Text style={styles.text}>{t('emergency.calm.text')}</Text>
        <HeldWave />
      </ScrollView>
      <Button label={t('emergency.calm.home')} onPress={() => router.back()} />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // Over the padding of the screen, which would cut the wave: it reaches both edges.
  scroll: {
    flex: 1,
    marginHorizontal: -spacing.screen,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
    justifyContent: 'center',
    paddingVertical: spacing.l,
  },
  text: {
    ...typography.bodyLarge,
    marginTop: spacing.s,
    marginBottom: spacing.xl,
    textAlign: 'center',
    color: colors.textSecondary,
  },
}));
