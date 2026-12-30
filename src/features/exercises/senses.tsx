import { useEffect, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { SENSES, type Sense } from '@/domain/senses';
import { ExerciseFrame } from '@/features/exercises/exercise-frame';
import { senseRule, senseThings } from '@/features/exercises/labels';
import { LitLines } from '@/features/exercises/lit-lines';
import { useFollowing } from '@/features/exercises/use-following';
import { useInView, useMotion } from '@/features/shared/use-motion';
import { Button } from '@/ui/button';
import { useIgnoreLateTaps } from '@/ui/late-taps';
import { Pressable } from '@/ui/pressable';
import { maxFontScale, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { RING_LINES } from '@/ui/tile-lines';

const RING = 84;
const GAP = 10;
// Three rings in a row at most.
const ROW = 300;

// The time to see the last ring light up.
const NEXT_MS = 750;

const GROW_MS = 500;
const SMALL = 0.8;

const NONE: readonly number[] = [];

// "Reviens ici": five things to see, four to touch, and so on. flust never asks what they are.
export function Senses() {
  const styles = useStyles();
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  const [touched, setTouched] = useState(NONE);
  const inView = useInView();
  const moves = useMotion() === 'moving';
  const sense: Sense | undefined = SENSES[at];
  const done = sense !== undefined && touched.length === sense.count;
  useIgnoreLateTaps(String(at));

  const go = (to: number) => {
    setAt(to);
    setTouched(NONE);
  };

  useEffect(() => {
    if (!done || !inView) return;
    const timer = setTimeout(() => {
      setAt((now) => now + 1);
      setTouched(NONE);
    }, NEXT_MS);
    return () => clearTimeout(timer);
  }, [done, inView]);

  if (sense === undefined) {
    return (
      <ExerciseFrame
        key="here"
        title={t('emergency.exercises.senses.here')}
        rule={t('emergency.exercises.senses.hereText')}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.rings}
        >
          {SENSES.map(({ id }) => (
            <Ring key={id} lit moves={moves} />
          ))}
        </View>
        <View style={styles.action}>
          <Button
            variant="pill"
            label={t('emergency.exercises.senses.again')}
            onPress={() => go(0)}
          />
        </View>
      </ExerciseFrame>
    );
  }

  const { id, count } = sense;
  const things = senseThings(t, sense);
  return (
    <ExerciseFrame
      key={id}
      title={things}
      spokenTitle={`${count} ${things}`}
      over={
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no"
          maxFontSizeMultiplier={maxFontScale.exerciseNumber}
          style={styles.number}
        >
          {count}
        </Text>
      }
      rule={senseRule(t, sense)}
    >
      <View style={styles.rings}>
        {Array.from({ length: count }, (_, index) => {
          const lit = touched.includes(index);
          return (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={t('emergency.exercises.senses.ring', {
                number: index + 1,
                count,
              })}
              accessibilityState={{ selected: lit }}
              onPress={() => {
                // Two taps can come before the first one is drawn.
                setTouched((now) => (now.includes(index) ? now : [...now, index]));
              }}
            >
              <Ring lit={lit} moves={moves} />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.action}>
        <Button
          variant="pill"
          label={t('emergency.exercises.senses.skip')}
          onPress={() => go(at + 1)}
        />
      </View>
    </ExerciseFrame>
  );
}

// It grows and lights up when it is touched.
function Ring({ lit, moves }: { lit: boolean; moves: boolean }) {
  const scale = useFollowing(lit ? 1 : SMALL, GROW_MS, moves);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <LitLines path={RING_LINES} lit={lit} moves={moves} height={RING} />
    </Animated.View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  number: {
    ...typography.senseNumber,
    textAlign: 'center',
    color: colors.text,
  },
  rings: {
    flexGrow: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignSelf: 'center',
    alignContent: 'center',
    justifyContent: 'center',
    gap: GAP,
    maxWidth: ROW,
    // The room of two rows, so that "Passer" stays in its place from one sense to the next.
    minHeight: 2 * RING + GAP,
    marginTop: spacing.l,
  },
  action: {
    alignItems: 'center',
    marginTop: spacing.m,
  },
}));
