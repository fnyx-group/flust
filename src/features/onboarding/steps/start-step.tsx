import { useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { localDayNumber } from '@/domain/local-time';
import { DEFAULT_LOCK_SETTINGS } from '@/domain/lock';
import { clampStart, defaultPastStart, startBounds } from '@/domain/start-point';
import type { Timestamp } from '@/domain/time';
import { finish, FINISH_ERROR_MESSAGES, type FinishError } from '@/features/onboarding/finish';
import { ProtectionCard } from '@/features/onboarding/steps/protection-card';
import { StartPicker } from '@/features/onboarding/steps/start-picker';
import { StepLayout } from '@/features/onboarding/step-layout';
import { useLock } from '@/features/lock/lock-context';
import { requestReminderSync } from '@/features/reminders/sync-requests';
import type { StepProps } from '@/features/onboarding/step-props';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { useSession } from '@/features/session/session-context';
import { useStorage } from '@/features/storage/storage-context';
import { SegmentedControl } from '@/ui/segmented-control';
import { typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type StartStepProps = Pick<StepProps, 'answers' | 'onChange' | 'progress' | 'onBack'>;

export function StartStep({ answers, onChange, progress, onBack }: StartStepProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const storage = useStorage();
  const { setJourney } = useSession();
  const lock = useLock();
  const [now, setNow] = useState(() => Date.now());
  const [lastPast, setLastPast] = useState<Timestamp | null>(
    answers.start.kind === 'past' ? answers.start.at : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FinishError | null>(null);
  // State updates land one render later, so a second tap in the same frame still sees busy false.
  const finishing = useRef(false);
  const bounds = startBounds(now);
  const { start } = answers;

  // Going back to "Pick a date" restores the last date picked rather than starting over.
  function chooseKind(kind: 'now' | 'past') {
    setError(null);
    if (kind === 'now') return onChange({ ...answers, start: { kind: 'now' } });
    const current = Date.now();
    const currentBounds = startBounds(current);
    setNow(current);
    const at =
      lastPast === null ? defaultPastStart(currentBounds) : clampStart(lastPast, currentBounds);
    onChange({ ...answers, start: { kind: 'past', at } });
  }

  function choosePast(at: Timestamp) {
    setError(null);
    setLastPast(at);
    onChange({ ...answers, start: { kind: 'past', at } });
  }

  // Android reads the message through its live region; iOS has no live regions, so it is
  // announced there.
  function showError(failure: FinishError) {
    setError(failure);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t(FINISH_ERROR_MESSAGES[failure]));
    }
  }

  // The session switches the navigator to the tabs once everything is stored.
  async function submit() {
    if (finishing.current) return;
    finishing.current = true;
    setBusy(true);
    setError(null);
    const at = Date.now();
    const result = await finish(
      storage.onboarding,
      answers,
      at,
      localDayNumber(at, deviceOffsetAt),
    );
    if (result.ok) {
      lock.applySettings({ ...DEFAULT_LOCK_SETTINGS, enabled: answers.protection.lock });
      requestReminderSync();
      setJourney(result.value);
      return;
    }
    finishing.current = false;
    setBusy(false);
    showError(result.error);
  }

  return (
    <StepLayout
      progress={progress}
      title={t('onboarding.start.title')}
      onBack={onBack}
      backDisabled={busy}
      action={{ label: t('onboarding.start.finish'), onPress: () => void submit(), disabled: busy }}
      footer={
        error !== null && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            {t(FINISH_ERROR_MESSAGES[error])}
          </Text>
        )
      }
    >
      <SegmentedControl
        accessibilityLabel={t('onboarding.start.label')}
        options={[
          { key: 'now', label: t('onboarding.start.now') },
          { key: 'past', label: t('onboarding.start.pickDate') },
        ]}
        selected={start.kind}
        onSelect={chooseKind}
      />
      {start.kind === 'past' && (
        <StartPicker
          at={start.at}
          bounds={bounds}
          onSelect={choosePast}
          onOpen={() => setNow(Date.now())}
        />
      )}
      <ProtectionCard
        protection={answers.protection}
        onChange={(protection) => onChange({ ...answers, protection })}
      />
    </StepLayout>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  error: {
    ...typography.body,
    textAlign: 'center',
    color: colors.text,
  },
}));
