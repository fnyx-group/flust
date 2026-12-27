import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Plan } from '@/domain/onboarding';
import { actionLabel, planCondition, planSentence } from '@/features/shared/preset-labels';
import { WriteIcon } from '@/ui/icons';
import { pressedOpacity, radii, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';
import { StillWave } from '@/ui/wave-drawing';

type PlanCardProps = {
  plan: Plan;
  onPress: () => void;
};

const WAVE = { height: 64, lines: 20 } as const;

// The two parts of a plan, one under the other, over a wave that leaves its room to large text.
// Screen readers read the whole sentence. The card opens the plan.
export function PlanCard({ plan, onPress }: PlanCardProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const { action } = plan;
  const wave = !useLargeText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={planSentence(t, plan)}
      accessibilityHint={t('profile.editPlanHint')}
      onPress={onPress}
      style={({ pressed }) => [styles.card, !wave && styles.plain, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <Text style={styles.condition}>
          {t('onboarding.plan.ifSpoken', { condition: planCondition(t, plan.trigger) })}
        </Text>
        <WriteIcon color={colors.text} />
      </View>
      <Text style={styles.action}>
        {action.kind === 'preset' ? actionLabel(t, action.id) : action.text}
      </Text>
      {wave && <StillWave height={WAVE.height} lines={WAVE.lines} inset={spacing.screen} />}
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.s,
    paddingTop: spacing.card,
    paddingHorizontal: spacing.screen,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.accentSurface,
    overflow: 'hidden',
  },
  plain: {
    paddingBottom: spacing.card,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.m,
  },
  condition: {
    ...typography.quote,
    flex: 1,
    color: colors.text,
  },
  action: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
}));
