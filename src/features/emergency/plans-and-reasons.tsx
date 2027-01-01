import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Plan, Reason } from '@/domain/onboarding';
import type { TrustedPerson } from '@/domain/trusted-person';
import { announce } from '@/features/filter/use-announce-change';
import { planSentence, reasonLabel } from '@/features/shared/preset-labels';
import { WriteToPerson } from '@/features/trusted-person/write-to-person';
import { ignoreLateTaps } from '@/ui/late-taps';
import { Pressable } from '@/ui/pressable';
import { SectionLabel } from '@/ui/section-label';
import { pressedOpacity, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type PlansAndReasonsProps = {
  plans: readonly Plan[];
  reasons: readonly Reason[];
  person: TrustedPerson | null;
  hidden: boolean;
  onHide: (hidden: boolean) => void;
};

// The plans, the trusted person, then the reasons. The button is on the line of the first label, in
// view without scrolling. Once all of it is hidden, that line is what is left, without the name. It is
// the same line and the same button, so a screen reader keeps its place.
export function PlansAndReasons({ plans, reasons, person, hidden, onHide }: PlansAndReasonsProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const hasPlans = plans.length > 0;
  const hasReasons = reasons.length > 0;
  if (!hasPlans && !hasReasons && person === null) return null;
  const personAlone = !hasPlans && !hasReasons;
  // The person is named as they are hidden, and not by the button that shows them again.
  const shown = personAlone ? 'personAlone' : 'plansAndReasons';
  const all = !personAlone && person !== null ? 'plansReasonsAndPerson' : shown;

  // The button stays under the finger: the second tap of a double tap would undo the first.
  function toggle() {
    ignoreLateTaps();
    onHide(!hidden);
    announce(t(hidden ? `emergency.${shown}.shown` : `emergency.${all}.hidden`), true);
  }

  function firstLabel(): string {
    if (personAlone) return t('trustedPerson.title');
    if (hidden) return t('emergency.plansAndReasons.title');
    if (hasPlans) return t(plans.length > 1 ? 'emergency.plans' : 'emergency.plan');
    return t(person === null ? 'emergency.reasons' : 'trustedPerson.title');
  }

  // Without a plan or a person, the reasons have the line of the button as their label.
  const reasonsFirst = !hasPlans && person === null;
  return (
    <>
      <View style={[styles.first, hasPlans ? styles.plans : styles.reasons]}>
        <View style={styles.labelLine}>
          <SectionLabel>{firstLabel()}</SectionLabel>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              hidden ? `emergency.${shown}.showSpoken` : `emergency.${all}.hideSpoken`,
            )}
            onPress={toggle}
            style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
          >
            <Text style={styles.toggleLabel}>
              {t(`emergency.plansAndReasons.${hidden ? 'show' : 'hide'}`)}
            </Text>
          </Pressable>
        </View>
        {!hidden && <PlanTexts plans={plans} />}
        {!hidden && person !== null && (
          <WriteToPerson key={person.number.written} person={person} />
        )}
        {!hidden && reasonsFirst && <ReasonTexts reasons={reasons} />}
      </View>
      {!hidden && !reasonsFirst && hasReasons && (
        <View style={styles.reasons}>
          <SectionLabel>{t('emergency.reasons')}</SectionLabel>
          <ReasonTexts reasons={reasons} />
        </View>
      )}
    </>
  );
}

// One sentence per plan, in their order. The list is only read here, and two plans can read the same,
// so the index is the key.
function PlanTexts({ plans }: { plans: readonly Plan[] }) {
  const styles = useStyles();
  const { t } = useTranslation();
  return plans.map((plan, index) => (
    <Text key={index} style={styles.plan}>
      {planSentence(t, plan)}
    </Text>
  ));
}

// One line per reason.
function ReasonTexts({ reasons }: { reasons: readonly Reason[] }) {
  const styles = useStyles();
  const { t } = useTranslation();
  return reasons.map((reason, index) => (
    <Text key={reason.kind === 'preset' ? reason.id : `custom-${index}`} style={styles.reason}>
      {reason.kind === 'preset' ? reasonLabel(t, reason.id) : reason.text}
    </Text>
  ));
}

const { lineHeight } = typography.sectionLabel;

// What the button needs over its line and under it to be 48 points high.
const AROUND = (sizes.touchTarget - lineHeight) / 2;

const useStyles = makeStyles(({ colors }) => ({
  plans: {
    gap: spacing.s,
    marginTop: spacing.s,
  },
  reasons: {
    gap: spacing.s,
    marginTop: spacing.m,
  },
  // The button goes a little over what is around its line, and is touched first there.
  first: {
    zIndex: 1,
  },
  // With large text, the button goes under the label, at the same end.
  labelLine: {
    zIndex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.m,
  },
  // The negative margins take back the height of the touch target: the line is as high as its label.
  toggle: {
    minWidth: sizes.touchTarget,
    alignItems: 'flex-end',
    marginLeft: 'auto',
    marginVertical: -AROUND,
    paddingVertical: AROUND,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  toggleLabel: {
    ...typography.textButton,
    lineHeight,
    color: colors.textSecondary,
  },
  plan: {
    ...typography.quote,
    color: colors.text,
  },
  reason: {
    ...typography.bodyLarge,
    color: colors.text,
  },
}));
