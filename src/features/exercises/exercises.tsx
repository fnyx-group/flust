import { useEffect, useRef, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useTranslation } from 'react-i18next';

import { CountdownChip } from '@/features/emergency/countdown-chip';
import { ExerciseList } from '@/features/exercises/exercise-list';
import type { Exercise } from '@/features/exercises/labels';
import { Puzzle } from '@/features/exercises/puzzle';
import { Senses } from '@/features/exercises/senses';
import { Surf } from '@/features/exercises/surf';
import { useInView } from '@/features/shared/use-motion';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { BackIcon } from '@/ui/icons';
import { InPlace } from '@/ui/in-place';
import { useIgnoreLateTaps } from '@/ui/late-taps';
import { spacing } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

const SCREENS = { puzzle: Puzzle, surf: Surf, senses: Senses } as const;

type ExercisesProps = {
  onBack: () => void;
  onHeld: () => void;
  onTalk: () => void;
  talkHint: string;
};

// "Fais autre chose un moment", in the place of the breathing: the urge screen stays open under it,
// with its visit and its clock. Back goes from an exercise to the list, then to the breathing.
export function Exercises({ onBack, onHeld, onTalk, talkHint }: ExercisesProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const [open, setOpen] = useState<Exercise | null>(null);
  useIgnoreLateTaps(open ?? 'list');

  const back = open === null ? onBack : () => setOpen(null);
  useSystemBack(back);

  const Shown = open === null ? null : SCREENS[open];
  return (
    // Around the scroll too, for the slider in it.
    <GestureHandlerRootView style={styles.fill}>
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t(`emergency.exercises.${open === null ? 'toBreathing' : 'toList'}`)}
          icon={BackIcon}
          onPress={back}
        />
        <CountdownChip />
      </View>
      <InPlace opened>{Shown === null ? <ExerciseList onOpen={setOpen} /> : <Shown />}</InPlace>
      <View style={styles.exits}>
        <Button label={t('emergency.held')} onPress={onHeld} />
        <Button
          variant="plain"
          label={t('emergency.talk')}
          accessibilityHint={talkHint}
          onPress={onTalk}
        />
      </View>
    </GestureHandlerRootView>
  );
}

// The back button and the back gesture of Android. Not under another screen or the lock, which have
// their own way back.
function useSystemBack(back: () => void) {
  const inView = useInView();
  const latest = useRef(back);
  useEffect(() => {
    latest.current = back;
  });
  useEffect(() => {
    if (!inView) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current();
      return true;
    });
    return () => subscription.remove();
  }, [inView]);
}

const useStyles = makeStyles(() => ({
  fill: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
  exits: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
