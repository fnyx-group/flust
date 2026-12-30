import { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { RhythmId } from '@/domain/breathing';
import { ClockContext } from '@/features/clock/clock-context';
import { createElapsedClock } from '@/features/clock/elapsed-clock';
import { nativeElapsedClockDeps } from '@/features/clock/native-clock';
import { BreathingFlower } from '@/features/emergency/breathing-flower';
import { rhythmName, rhythmOptions } from '@/features/emergency/labels';
import type { Rhythm } from '@/features/emergency/use-rhythm';
import { ExpandIcon } from '@/ui/icons';
import { OptionSheet } from '@/ui/option-sheet';
import { Pressable } from '@/ui/pressable';
import { pressedOpacity, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type BreathingGuideProps = {
  size: number;
  rhythm: Rhythm;
  onChoose: (rhythm: RhythmId) => void;
};

// The name of the rhythm, which opens the list of the others, over the flower that follows it.
export function BreathingGuide({ size, rhythm, onChoose }: BreathingGuideProps) {
  return (
    <>
      <RhythmPicker selected={rhythm.id} onSelect={onChoose} />
      <Breath rhythm={rhythm} size={size} />
    </>
  );
}

type BreathProps = { rhythm: Rhythm; size: number };

const startBreath = (rhythm: RhythmId) => ({
  rhythm,
  clock: createElapsedClock(nativeElapsedClockDeps),
});

// Another rhythm starts a new breath, and the same one, chosen again, goes on. Each breath has a clock
// of its own, so that it starts at its first second, and the seconds change with the phases, whatever
// the time on the clock of the screen. The flower stays: only its clock and its words start again, and
// its petals are never drawn twice.
export function Breath({ rhythm: { id, known }, size }: BreathProps) {
  const [breath, setBreath] = useState(() => startBreath(id));
  if (breath.rhythm !== id) setBreath(startBreath(id));
  return (
    <ClockContext value={breath.clock}>
      <BreathingFlower rhythm={breath.rhythm} known={known} size={size} />
    </ClockContext>
  );
}

type RhythmPickerProps = { selected: RhythmId; onSelect: (rhythm: RhythmId) => void };

function RhythmPicker({ selected, onSelect }: RhythmPickerProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const name = rhythmName(t, selected);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('emergency.rhythm.current', { name })}
        accessibilityHint={t('emergency.rhythm.hint')}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.picker, pressed && styles.pressed]}
      >
        <Text style={styles.name}>{name}</Text>
        <ExpandIcon color={colors.textSecondary} size={sizes.chevron} />
      </Pressable>
      <OptionSheet
        visible={open}
        title={t('emergency.rhythm.title')}
        closeLabel={t('emergency.close')}
        options={rhythmOptions(t)}
        selected={selected}
        onSelect={onSelect}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  picker: {
    minHeight: sizes.touchTarget,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    paddingHorizontal: spacing.m,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  name: {
    ...typography.textButton,
    flexShrink: 1,
    color: colors.textSecondary,
  },
}));
