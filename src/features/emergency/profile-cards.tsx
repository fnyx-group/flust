import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Plan, Reason } from '@/domain/onboarding';
import { planSentence, reasonLabel } from '@/features/shared/preset-labels';
import { Marker } from '@/ui/marker';
import { SectionLabel } from '@/ui/section-label';
import { radii, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

// One sentence per plan, in their order, on the plan card.
export function PlansCard({ plans }: { plans: readonly Plan[] }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.card}>
      <Marker color={colors.calm}>
        {t(plans.length > 1 ? 'emergency.plans' : 'emergency.plan')}
      </Marker>
      {/* The list is only read here, and two plans can read the same, so the index is the key. */}
      {plans.map((plan, index) => (
        <Text key={index} style={styles.plan}>
          {planSentence(t, plan)}
        </Text>
      ))}
    </View>
  );
}

// One pill per reason, under their label.
export function ReasonsList({ reasons }: { reasons: readonly Reason[] }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.reasons}>
      <SectionLabel color={colors.accentText}>{t('emergency.reasons')}</SectionLabel>
      {reasons.map((reason, index) => (
        <View key={reason.kind === 'preset' ? reason.id : `custom-${index}`} style={styles.reason}>
          <Text style={styles.reasonText}>
            {reason.kind === 'preset' ? reasonLabel(t, reason.id) : reason.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.s,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.accentSurface,
  },
  plan: {
    ...typography.quote,
    color: colors.text,
  },
  reasons: {
    alignItems: 'flex-start',
    gap: spacing.s,
  },
  reason: {
    paddingHorizontal: spacing.chipHorizontal,
    paddingVertical: spacing.chipVertical,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  reasonText: {
    ...typography.bodyLarge,
    color: colors.text,
  },
}));
