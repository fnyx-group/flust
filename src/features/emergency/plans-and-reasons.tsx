import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Plan, Reason } from '@/domain/onboarding';
import { planSentence, reasonLabel } from '@/features/shared/preset-labels';
import { SectionLabel } from '@/ui/section-label';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// One sentence per plan, in their order.
export function PlanList({ plans }: { plans: readonly Plan[] }) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.plans}>
      <SectionLabel>{t(plans.length > 1 ? 'emergency.plans' : 'emergency.plan')}</SectionLabel>
      {/* The list is only read here, and two plans can read the same, so the index is the key. */}
      {plans.map((plan, index) => (
        <Text key={index} style={styles.plan}>
          {planSentence(t, plan)}
        </Text>
      ))}
    </View>
  );
}

// One line per reason, under their label.
export function ReasonsList({ reasons }: { reasons: readonly Reason[] }) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.reasons}>
      <SectionLabel>{t('emergency.reasons')}</SectionLabel>
      {reasons.map((reason, index) => (
        <Text key={reason.kind === 'preset' ? reason.id : `custom-${index}`} style={styles.reason}>
          {reason.kind === 'preset' ? reasonLabel(t, reason.id) : reason.text}
        </Text>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  plans: {
    gap: spacing.s,
    marginTop: spacing.s,
  },
  plan: {
    ...typography.quote,
    color: colors.text,
  },
  reasons: {
    gap: spacing.s,
    marginTop: spacing.m,
  },
  reason: {
    ...typography.bodyLarge,
    color: colors.text,
  },
}));
