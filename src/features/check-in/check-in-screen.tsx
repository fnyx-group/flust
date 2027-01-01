import { useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { todaysCheckIn, URGE_LEVELS, type UrgeLevel } from '@/domain/check-in';
import { localDayNumber } from '@/domain/local-time';
import { RISK_MOMENT_IDS, toggleRiskMoment, type RiskMomentId } from '@/domain/presets';
import { ClockContext, useClock } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { MoodPicker } from '@/features/check-in/mood-picker';
import { NoteField } from '@/features/check-in/note-field';
import {
  draftOf,
  isComplete,
  saveCheckIn,
  SAVE_CHECK_IN_ERROR_MESSAGES,
  type CheckInDraft,
  type SaveCheckInError,
} from '@/features/check-in/save-check-in';
import { useRouter } from '@/features/navigation/use-router';
import { useSession } from '@/features/session/session-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { riskMomentLabel } from '@/features/shared/preset-labels';
import { formatDay } from '@/features/shared/time-picker/format';
import { useDraft } from '@/features/shared/use-draft';
import { useLeaveTyped } from '@/features/shared/use-leave-typed';
import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { useStorage } from '@/features/storage/storage-context';
import { Button } from '@/ui/button';
import { ChipList } from '@/ui/chip-list';
import { IconButton } from '@/ui/icon-button';
import { BackIcon } from '@/ui/icons';
import { KeyboardScreen, useFollowedScroll } from '@/ui/keyboard-screen';
import { ScreenTitle } from '@/ui/screen-title';
import { SectionLabel } from '@/ui/section-label';
import { SegmentedControl } from '@/ui/segmented-control';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// Ticks fall on the minute; the date only changes at local midnight.
const CLOCK_ANCHOR = 0;

// Opening the screen again the same local day loads the answers saved that day. Saving is only
// possible once a mood and an urge level are chosen, and the screen cannot be removed while it
// saves. Leaving asks first when a note was written. Nothing on it reads or mentions lapses.
export function CheckInScreen() {
  const styles = useStyles();
  const router = useRouter();
  const savedRouter = useRouter({ afterSave: true });
  const { t } = useTranslation();
  const storage = useStorage();
  const { checkIns, setCheckIn } = useSession();
  const [clock] = useState(() => createMinuteClock(CLOCK_ANCHOR, nativeClockDeps));
  const [saved] = useState(() =>
    draftOf(todaysCheckIn(checkIns, localDayNumber(Date.now(), deviceOffsetAt))),
  );
  const { draft, latest, change: changeDraft } = useDraft<CheckInDraft>(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SaveCheckInError | null>(null);
  // State updates land one render later, so a second tap in the same frame still sees busy false.
  const saving = useRef(false);
  const note = draft.note.trim();
  const leaving = useLeaveTyped({
    typed: note !== '' && note !== saved.note.trim(),
    edits: saved.note !== '',
    busy,
    saving,
  });
  const follow = useFollowedScroll(useReduceMotion() !== false);

  function change(next: Partial<CheckInDraft>) {
    setError(null);
    changeDraft((previous) => ({ ...previous, ...next }));
  }

  // Android reads the message through its live region; iOS has no live regions, so it is
  // announced there.
  function showError(failure: SaveCheckInError) {
    setError(failure);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t(SAVE_CHECK_IN_ERROR_MESSAGES[failure]));
    }
  }

  async function save() {
    const answers = latest();
    if (saving.current || !isComplete(answers)) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    const result = await saveCheckIn(storage.checkIns, answers, Date.now(), deviceOffsetAt);
    // busy keeps the screen from leaving: it turns false in the same handler as letGo, so the
    // prop and the prevention state stay in sync. saving stays set, so no second save starts.
    if (result.ok) {
      setCheckIn(result.value);
      setBusy(false);
      leaving.letGo();
      savedRouter.back();
      return;
    }
    saving.current = false;
    setBusy(false);
    showError(result.error);
  }

  return (
    <ClockContext value={clock}>
      <KeyboardScreen
        follow={follow}
        contentContainerStyle={styles.content}
        header={
          <View style={styles.header}>
            <IconButton
              accessibilityLabel={t('checkIn.back')}
              icon={BackIcon}
              disabled={busy}
              onPress={() => router.back()}
            />
            <CheckInDate />
          </View>
        }
        footer={
          <View style={styles.footer}>
            {error !== null && (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
                {t(SAVE_CHECK_IN_ERROR_MESSAGES[error])}
              </Text>
            )}
            <Button
              label={t('checkIn.save')}
              onPress={() => void save()}
              disabled={busy || !isComplete(draft)}
            />
          </View>
        }
        overlay={leaving.sheet}
      >
        <ScreenTitle>{t('checkIn.title')}</ScreenTitle>
        <MoodPicker selected={draft.mood} onSelect={(mood) => change({ mood })} />
        <View style={styles.field}>
          <SectionLabel over="question">{t('checkIn.urge')}</SectionLabel>
          <SegmentedControl
            accessibilityLabel={t('checkIn.urge')}
            options={URGE_LEVELS.map((key) => ({
              key,
              label: t(`checkIn.urgeLevels.${key}`),
            }))}
            selected={draft.urge}
            onSelect={(urge: UrgeLevel) => change({ urge })}
          />
        </View>
        <View style={styles.field}>
          <SectionLabel over="question">{t('checkIn.context')}</SectionLabel>
          <ChipList
            items={RISK_MOMENT_IDS.map((id) => ({
              key: id,
              label: riskMomentLabel(t, id),
              selected: draft.context.includes(id),
            }))}
            onToggle={(id: RiskMomentId) =>
              change({ context: toggleRiskMoment(latest().context, id) })
            }
          />
        </View>
        <NoteField value={draft.note} onChangeText={(note) => change({ note })} />
      </KeyboardScreen>
    </ClockContext>
  );
}

// A component of its own, so that the clock ticks it subscribes to re-render nothing else.
function CheckInDate() {
  const styles = useStyles();
  const { i18n } = useTranslation();
  const day = useClock((now) => localDayNumber(now, deviceOffsetAt));
  return <Text style={styles.date}>{formatDay(i18n.language, day)}</Text>;
}

const useStyles = makeStyles(({ colors }) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
    marginBottom: spacing.underHeader,
  },
  date: {
    ...typography.sectionLabel,
    flexShrink: 1,
    textAlign: 'right',
    color: colors.text,
  },
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  field: {
    gap: spacing.fieldLabel,
  },
  footer: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
  error: {
    ...typography.body,
    textAlign: 'center',
    color: colors.text,
  },
}));
