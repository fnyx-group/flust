import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ExerciseFrame } from '@/features/exercises/exercise-frame';
import { EXERCISES, exerciseName, type Exercise } from '@/features/exercises/labels';
import { Pressable } from '@/ui/pressable';
import { StillLines } from '@/ui/still-lines';
import { pressedOpacity, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { BENT_LINES, RING_LINES, SWELL_LINES } from '@/ui/tile-lines';
import { useLargeText } from '@/ui/use-large-text';

const DRAWING = 84;

const DRAWINGS = { puzzle: BENT_LINES, surf: SWELL_LINES, senses: RING_LINES } as const;

export function ExerciseList({ onOpen }: { onOpen: (exercise: Exercise) => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  // Large text takes the room of the drawings.
  const large = useLargeText();
  return (
    <ExerciseFrame title={t('emergency.exercises.title')}>
      <View style={styles.list}>
        {EXERCISES.map((exercise, index) => {
          const name = exerciseName(t, exercise);
          const detail = t(`emergency.exercises.${exercise}.detail`);
          return (
            <Pressable
              key={exercise}
              accessibilityRole="button"
              accessibilityLabel={[name, detail].join(', ')}
              accessibilityHint={
                exercise === 'puzzle' ? t('emergency.exercises.puzzle.hint') : undefined
              }
              onPress={() => onOpen(exercise)}
              style={({ pressed }) => [
                styles.row,
                index > 0 && styles.separated,
                pressed && styles.pressed,
              ]}
            >
              {!large && (
                <StillLines path={DRAWINGS[exercise]} color={colors.wave} height={DRAWING} />
              )}
              <View style={styles.texts}>
                <Text style={styles.name}>{name}</Text>
                <Text style={styles.detail}>{detail}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </ExerciseFrame>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  list: {
    marginVertical: 'auto',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingVertical: spacing.l,
  },
  separated: {
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  texts: {
    flex: 1,
    gap: spacing.xxs,
  },
  name: {
    ...typography.quote,
    color: colors.text,
  },
  detail: {
    ...typography.paragraphSmall,
    color: colors.textSecondary,
  },
}));
