import { useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ProfileEntries } from '@/data/profile-repository';
import { RISK_MOMENT_IDS, toggleRiskMoment, type RiskMomentId } from '@/domain/presets';
import { canAddPlan, canAddReason, MAX_PLANS, MAX_REASONS } from '@/domain/profile';
import { useGoBack } from '@/features/navigation/use-go-back';
import { useRouter } from '@/features/navigation/use-router';
import { EntriesUnavailable } from '@/features/profile/entries-unavailable';
import { reasonText } from '@/features/profile/labels';
import { useProfileEntries } from '@/features/profile/use-profile-entries';
import { requestReminderSync } from '@/features/reminders/sync-requests';
import {
  riskMomentLabel,
  planActionLabel,
  planCondition,
  planSentence,
} from '@/features/shared/preset-labels';
import { RefreshNotice } from '@/features/shared/refresh-notice';
import { useStorage } from '@/features/storage/storage-context';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ChipList } from '@/ui/chip-list';
import { AddRow, NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScreenTitle } from '@/ui/screen-title';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLatest } from '@/ui/use-latest';

export function ReasonsAndPlansScreen() {
  const { t } = useTranslation();
  const storage = useStorage();
  const { state, update, retry } = useProfileEntries(storage.profile);
  if (state.status === 'loading') return <EntriesUnavailable message={null} />;
  if (state.status === 'failed') {
    return <EntriesUnavailable message={t('profile.loadFailed')} onRetry={retry} />;
  }
  return (
    <ReasonsAndPlans
      entries={state.value}
      refreshFailures={state.refreshFailures}
      update={update}
      retry={retry}
    />
  );
}

type NoticeKind = 'reason-limit' | 'plan-limit' | 'save-failed' | null;

type ReasonsAndPlansProps = {
  entries: ProfileEntries;
  refreshFailures: number;
  update: (change: (entries: ProfileEntries) => ProfileEntries) => void;
  retry: () => void;
};

// Reasons and plans open their own screen. Risk moments are saved as they are toggled, like the
// chips of the onboarding. Adding beyond a limit says so where the user tapped, calmly, for as long
// as the list is full.
function ReasonsAndPlans({ entries, refreshFailures, update, retry }: ReasonsAndPlansProps) {
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  const storage = useStorage();
  const [notice, setNotice] = useState<NoticeKind>(null);
  const riskMomentsRef = useLatest(entries.riskMoments);

  function show(next: Exclude<NoticeKind, null>) {
    setNotice(next);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(noticeText(next));
  }

  function noticeText(kind: Exclude<NoticeKind, null>): string {
    if (kind === 'reason-limit') return t('profile.reasonLimit', { count: MAX_REASONS });
    if (kind === 'plan-limit') return t('profile.planLimit', { count: MAX_PLANS });
    return t('profile.saveFailed');
  }

  function noticeFor(kind: Exclude<NoticeKind, null>): string | null {
    if (kind === 'reason-limit' && canAddReason(entries.reasons)) return null;
    if (kind === 'plan-limit' && canAddPlan(entries.plans)) return null;
    return notice === kind ? noticeText(kind) : null;
  }

  function addReason() {
    if (!canAddReason(entries.reasons)) return show('reason-limit');
    setNotice(null);
    router.push('/reason');
  }

  function addPlan() {
    if (!canAddPlan(entries.plans)) return show('plan-limit');
    setNotice(null);
    router.push('/plan');
  }

  // Shown at once, and read again behind the save in the queue of the database: no older read lands
  // over it, and a failed save puts back what is stored. The evening and the weekend have a reminder
  // of their own, so reminders are planned again.
  async function toggleMoment(id: RiskMomentId) {
    setNotice(null);
    const next = toggleRiskMoment(riskMomentsRef.current, id);
    riskMomentsRef.current = next;
    const saving = storage.profile.saveRiskMoments(next);
    update((previous) => ({ ...previous, riskMoments: next }));
    retry();
    const saved = await saving;
    if (!saved.ok) return show('save-failed');
    // It holds every choice before it too, even one whose own save failed.
    setNotice((shown) => (shown === 'save-failed' ? null : shown));
    requestReminderSync();
  }

  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('profile.back')} onBack={goBack} />
      <RefreshNotice
        failures={refreshFailures}
        message={t('profile.refreshFailed')}
        retryLabel={t('profile.retry')}
        onRetry={retry}
      />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <ScreenTitle>{t('profile.title')}</ScreenTitle>
          <Text style={styles.subtitle}>{t('profile.subtitle')}</Text>
        </View>
        <Section label={t('profile.reasons')} notice={noticeFor('reason-limit')}>
          <RowGroup>
            {entries.reasons.map(({ id, reason }) => (
              <NavRow
                key={id}
                label={reasonText(t, reason)}
                accessibilityHint={t('profile.editReasonHint')}
                onPress={() => router.push({ pathname: '/reason', params: { id: String(id) } })}
              />
            ))}
            <AddRow label={t('profile.addReason')} onPress={addReason} />
          </RowGroup>
        </Section>
        <Section label={t('profile.plans')}>
          <RowGroup>
            {entries.plans.map(({ id, plan }) => (
              <NavRow
                key={id}
                label={t('onboarding.plan.ifSpoken', { condition: planCondition(t, plan.trigger) })}
                subtitle={planActionLabel(t, plan.action)}
                accessibilityLabel={planSentence(t, plan)}
                accessibilityHint={t('profile.editPlanHint')}
                onPress={() => router.push({ pathname: '/plan', params: { id: String(id) } })}
              />
            ))}
          </RowGroup>
        </Section>
        <Section label={t('profile.riskMoments')} notice={noticeFor('save-failed')}>
          <ChipList
            items={RISK_MOMENT_IDS.map((id) => ({
              key: id,
              label: riskMomentLabel(t, id),
              selected: entries.riskMoments.includes(id),
            }))}
            onToggle={(id) => void toggleMoment(id)}
          />
        </Section>
      </ScrollView>
      <View style={styles.footer}>
        <Notice text={noticeFor('plan-limit')} />
        <Button label={t('profile.addPlan')} onPress={addPlan} />
      </View>
    </Screen>
  );
}

function Section({
  label,
  notice = null,
  children,
}: {
  label: string;
  notice?: string | null;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <SectionLabel>{label}</SectionLabel>
      {children}
      <Notice text={notice} />
    </View>
  );
}

function Notice({ text }: { text: string | null }) {
  const styles = useStyles();
  if (text === null) return null;
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
      {text}
    </Text>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  scroll: {
    flex: 1,
  },
  intro: {
    gap: spacing.s,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
  content: {
    gap: spacing.xxl,
    paddingBottom: spacing.xl,
  },
  section: {
    gap: spacing.m,
  },
  notice: {
    ...typography.body,
    color: colors.text,
    paddingHorizontal: spacing.xs,
  },
  footer: {
    gap: spacing.s,
    paddingTop: spacing.m,
  },
}));
