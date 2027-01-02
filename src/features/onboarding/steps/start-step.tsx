import { useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { localDayNumber } from '@/domain/local-time';
import { DEFAULT_LOCK_SETTINGS } from '@/domain/lock';
import type { Protection } from '@/domain/onboarding';
import { clampStart, defaultPastStart, startBounds } from '@/domain/start-point';
import { finish, FINISH_ERROR_MESSAGES, type FinishError } from '@/features/onboarding/finish';
import { ProtectionCard } from '@/features/onboarding/steps/protection-card';
import { StartPicker } from '@/features/onboarding/steps/start-picker';
import { StepLayout } from '@/features/onboarding/step-layout';
import { useUnderWay } from '@/features/onboarding/use-under-way';
import { useLock } from '@/features/lock/lock-context';
import { whenUnanswered } from '@/features/lock/unanswered';
import { requestReminderSync } from '@/features/reminders/sync-requests';
import type { StepProps } from '@/features/onboarding/step-props';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { useSession } from '@/features/session/session-context';
import type { ChangeTime } from '@/features/shared/time-picker/change-time';
import { useStorage } from '@/features/storage/storage-context';
import { SegmentedControl } from '@/ui/segmented-control';
import { typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type StartStepProps = Pick<
  StepProps,
  'answers' | 'latestAnswers' | 'onChange' | 'progress' | 'onBack'
>;

export function StartStep({ answers, latestAnswers, onChange, progress, onBack }: StartStepProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const storage = useStorage();
  const { setJourney } = useSession();
  const lock = useLock();
  const [now, setNow] = useState(() => Date.now());
  const lastPast = useRef(answers.start.kind === 'past' ? answers.start.at : null);
  const [error, setError] = useState<FinishError | null>(null);
  const { underWay, isFinishing, start: begin } = useUnderWay();
  const bounds = startBounds(now);
  const { start } = answers;

  // Going back to "Pick a date" restores the last date picked rather than starting over.
  function chooseKind(kind: 'now' | 'past') {
    setError(null);
    if (kind === 'now') return onChange((latest) => ({ ...latest, start: { kind: 'now' } }));
    const current = Date.now();
    const currentBounds = startBounds(current);
    setNow(current);
    const at =
      lastPast.current === null
        ? defaultPastStart(currentBounds)
        : clampStart(lastPast.current, currentBounds);
    onChange((latest) => ({ ...latest, start: { kind: 'past', at } }));
  }

  function choosePast(change: ChangeTime) {
    setError(null);
    const { start: latest } = latestAnswers();
    const from = latest.kind === 'past' ? latest.at : lastPast.current;
    if (from === null) return;
    const at = change(from);
    lastPast.current = at;
    onChange((latest) => ({ ...latest, start: { kind: 'past', at } }));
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
    const end = begin('finishing');
    if (end === null) return;
    setError(null);
    const at = Date.now();
    const final = latestAnswers();
    const result = await finish(storage.onboarding, final, at, localDayNumber(at, deviceOffsetAt));
    if (result.ok) {
      lock.applySettings({ ...DEFAULT_LOCK_SETTINGS, enabled: final.protection.lock });
      requestReminderSync();
      setJourney(result.value);
      return;
    }
    end();
    showError(result.error);
  }

  // A prompt that is never answered gives the screen back too: the switch stays off.
  async function ask(task: () => Promise<void>) {
    const end = begin('asking');
    if (end === null) return;
    const stopWaiting = whenUnanswered(end);
    await task();
    stopWaiting();
    end();
  }

  // What is stored at the end was read when it began: nothing changes after that, not even by an
  // answer that comes late.
  function protect(change: Partial<Protection>) {
    if (isFinishing()) return;
    onChange((latest) => ({ ...latest, protection: { ...latest.protection, ...change } }));
  }

  return (
    <StepLayout
      progress={progress}
      title={t('onboarding.start.title')}
      onBack={onBack}
      backDisabled={underWay !== null}
      action={{
        label: t('onboarding.start.finish'),
        onPress: () => void submit(),
        disabled: underWay !== null,
      }}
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
        onChange={protect}
        disabled={underWay !== null}
        onAsk={(task) => void ask(task)}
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
