import { useEffect, useState } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { FixedThemeScreen } from '@/features/appearance/fixed-theme-screen';
import { useRouter } from '@/features/navigation/use-router';
import { useSwell } from '@/features/shared/use-swell';
import { useErasedNotice, useStorage } from '@/features/storage/storage-context';
import {
  fallbackLanguage,
  isLanguage,
  supportedLanguages,
  type Language,
} from '@/lib/i18n/language';
import { BrandHeader } from '@/ui/brand/brand-header';
import { Button } from '@/ui/button';
import { LanguageIcon, NextIcon } from '@/ui/icons';
import { WELCOME_LOOP } from '@/ui/loop';
import { LoopRoom } from '@/ui/loop-room';
import { OptionSheet } from '@/ui/option-sheet';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { TagButton } from '@/ui/tag';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { Title } from '@/ui/title';

type WelcomeStepProps = {
  onStart: () => void;
};

// On the violet of the mark in every theme. The route keeps the background of the theme: it is the
// first screen, so the splash gives way to it at once, and the next steps are on that background.
export function WelcomeStep({ onStart }: WelcomeStepProps) {
  return (
    <FixedThemeScreen name="violet">
      <Welcome onStart={onStart} />
    </FixedThemeScreen>
  );
}

function Welcome({ onStart }: WelcomeStepProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const router = useRouter();
  const erasedNotice = useErasedNotice();
  const swell = useSwell();

  // Announced once this screen has mounted, so the focus moving to it does not cut it off.
  useEffect(() => {
    if (erasedNotice.take()) {
      AccessibilityInfo.announceForAccessibilityWithOptions(t('erase.done'), { queue: true });
    }
  }, [erasedNotice, t]);

  return (
    <Screen bottomInset>
      <ScrollView
        titled
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.top}>
          <BrandHeader />
          <LanguageChoice />
        </View>
        <LoopRoom loop={WELCOME_LOOP} color={colors.text} size={LOOP_SIZE} phase={swell} />
        <View style={styles.texts}>
          <Title type="welcomeTitle">{t('onboarding.welcome.title')}</Title>
          <Text style={styles.paragraph}>{t('onboarding.welcome.promise')}</Text>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Button icon={NextIcon} label={t('onboarding.welcome.start')} onPress={onStart} />
        <Button
          variant="plain"
          label={t('onboarding.welcome.restore')}
          onPress={() => router.push('/restore')}
        />
      </View>
    </Screen>
  );
}

// The size of the mock-up, on a screen that has the room.
const LOOP_SIZE = 353;

// The choice is applied at once and saved, so the rest of the onboarding is in that language.
function LanguageChoice() {
  const { t, i18n } = useTranslation();
  const storage = useStorage();
  const [open, setOpen] = useState(false);
  const current: Language = isLanguage(i18n.language) ? i18n.language : fallbackLanguage;
  const currentLabel = t(`languages.${current}`);

  function choose(language: Language) {
    void i18n.changeLanguage(language);
    void storage.settings.saveLanguage(language);
  }

  return (
    <>
      <TagButton
        icon={LanguageIcon}
        label={currentLabel}
        accessibilityLabel={t('onboarding.welcome.language', { language: currentLabel })}
        accessibilityHint={t('onboarding.welcome.languageHint')}
        onPress={() => setOpen(true)}
      />
      <OptionSheet
        visible={open}
        title={t('onboarding.welcome.languageTitle')}
        closeLabel={t('onboarding.close')}
        options={supportedLanguages.map((language) => ({
          key: language,
          label: t(`languages.${language}`),
        }))}
        selected={current}
        onSelect={choose}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: {
    flex: 1,
  },
  // Spread over the screen when it fits, and scrolls at large text and display sizes.
  content: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: spacing.l,
    paddingBottom: spacing.xl,
  },
  // The language pill wraps under the name when both no longer fit side by side.
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
  texts: {
    gap: spacing.m,
  },
  paragraph: {
    ...typography.paragraph,
    fontSize: 18,
    lineHeight: 26,
    color: colors.textSecondary,
  },
  // Always on screen, whatever the text above needs.
  footer: {
    gap: spacing.xs,
  },
}));
