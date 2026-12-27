import { useEffect, type ReactNode, type RefObject } from 'react';
import { BackHandler, Text, View, type ScrollViewInstance } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { StepProgress } from '@/domain/onboarding';
import { handleBackPress } from '@/features/onboarding/back-press';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { BackIcon, NextIcon } from '@/ui/icons';
import { ProgressBar } from '@/ui/progress-bar';
import { KeyboardScreen, useFollowedScroll } from '@/ui/keyboard-screen';
import { ScreenTitle } from '@/ui/screen-title';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type StepLayoutProps = {
  progress: StepProgress;
  title: string;
  subtitle?: string;
  // Over the title, and between the texts and the answers.
  drawing?: ReactNode;
  band?: ReactNode;
  children: ReactNode;
  action: { label: string; onPress: () => void; disabled?: boolean };
  onBack: () => void;
  // Set while the answers are being saved, so that going back cannot race the final save.
  backDisabled?: boolean;
  footer?: ReactNode;
  // For a step that scrolls by itself. The others follow the field being written.
  scrollRef?: RefObject<ScrollViewInstance | null>;
};

export function StepLayout({
  progress,
  title,
  subtitle,
  drawing,
  band,
  children,
  action,
  onBack,
  backDisabled = false,
  footer,
  scrollRef,
}: StepLayoutProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const follow = useFollowedScroll(useReduceMotion() !== false);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () =>
      handleBackPress(onBack, backDisabled),
    );
    return () => subscription.remove();
  }, [onBack, backDisabled]);

  return (
    <KeyboardScreen
      wide
      scrollRef={scrollRef}
      follow={scrollRef === undefined ? follow : undefined}
      contentContainerStyle={styles.content}
      header={
        <View style={styles.header}>
          <IconButton
            accessibilityLabel={t('onboarding.back')}
            icon={BackIcon}
            disabled={backDisabled}
            onPress={onBack}
          />
          <ProgressBar
            current={progress.current}
            total={progress.total}
            accessibilityLabel={t('onboarding.progress', progress)}
          />
        </View>
      }
      footer={
        <View style={styles.footer}>
          <Button
            icon={NextIcon}
            label={action.label}
            onPress={action.onPress}
            disabled={action.disabled}
          />
          {footer}
        </View>
      }
    >
      {drawing}
      <View style={styles.intro}>
        <ScreenTitle>{title}</ScreenTitle>
        {subtitle !== undefined && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      {band}
      {children}
    </KeyboardScreen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
    marginBottom: spacing.xl,
  },
  content: {
    gap: 28,
    paddingBottom: spacing.xl,
  },
  intro: {
    gap: spacing.m,
  },
  subtitle: {
    ...typography.bodyLarge,
    color: colors.textSecondary,
  },
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
