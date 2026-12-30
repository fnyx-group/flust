import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { breathingStep, type RhythmId } from '@/domain/breathing';
import { useClock, useTickClock } from '@/features/clock/clock-context';
import { sameFields, type TickClock } from '@/features/clock/minute-clock';
import { heartSize } from '@/features/emergency/breathing-drawing';
import { FullPetals } from '@/features/emergency/full-petals';
import { breathingLabel, spokenRhythm } from '@/features/emergency/labels';
import { useMotion } from '@/features/shared/use-motion';
import { curves, durations, restOf } from '@/ui/motion';
import { maxFontScale, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// Slow at both ends of each phase.
function openness(rhythm: RhythmId, elapsed: number): number {
  const { from, to, progress } = breathingStep(rhythm, elapsed);
  return from + (to - from) * curves.inOut(progress);
}

// The selectors of the clock, the same from one render to the next.
function stepsOf(rhythm: RhythmId) {
  return {
    shown(elapsed: number) {
      const { phase, secondsLeft } = breathingStep(rhythm, elapsed);
      return { phase, secondsLeft };
    },
    index: (elapsed: number) => breathingStep(rhythm, elapsed).index,
  };
}

type BreathingFlowerProps = {
  size: number;
  // Another one comes with a clock of its own, which starts another breath.
  rhythm: RhythmId;
  // Whether the rhythm is the one the person chose, and not the default while it is being read.
  known: boolean;
};

// The flower opens as the lungs fill and closes as they empty, on an elapsed clock that starts with
// the first breath. With reduce motion on, it stays open and only the text changes.
//
// Screen readers hear the rhythm once when it starts. After that, the phase is the value of the
// breathing guide, read again as it changes only while the guide has focus: iOS re-reads a
// focused element that updates frequently, which the progress bar role gives it, and TalkBack
// re-reads the focused element when its description changes. React Native has no accessibility
// focus event to do more.
export function BreathingFlower({ size, rhythm, known }: BreathingFlowerProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const motion = useMotion();
  const clock = useTickClock();
  const steps = useMemo(() => stepsOf(rhythm), [rhythm]);
  const shown = useClock(steps.shown, sameFields);
  const index = useClock(steps.index);
  const [open] = useState(() => new Animated.Value(openness(rhythm, clock.exactNow())));
  // The clock of the last movement.
  const followed = useRef<TickClock | null>(null);
  const spoken = spokenRhythm(t, rhythm);
  const label = breathingLabel(t, shown.phase);

  useEffect(() => {
    // Queued, since the focus also moves as the list of rhythms closes.
    if (known) AccessibilityInfo.announceForAccessibilityWithOptions(spoken, { queue: true });
  }, [known, spoken]);

  // Starts again at each phase and each time the screen is back in view, from where the elapsed time
  // puts it: a movement that was stopped meanwhile would otherwise lag behind the text. The screen
  // comes back between two ticks, so the time is read then and not taken from the last one. It then
  // moves along the rest of the curve, as if it had never stopped.
  //
  // Another breath starts closed, and may come while the flower is wide open. It then closes from where
  // it is, to where the new breath will be a moment later, and goes on from there.
  useEffect(() => {
    if (motion === 'still') {
      open.setValue(1);
      // The end of a movement that was just stopped comes after this, with the value it had reached.
      // The end of a movement that takes no time comes last, with this one.
      Animated.timing(open, { toValue: 1, duration: 0, useNativeDriver: true }).start();
    }
    if (motion !== 'moving') return;
    const now = clock.exactNow();
    const another = followed.current !== null && followed.current !== clock;
    followed.current = clock;
    const joinedAt = another ? now + durations.fade : now;
    const { from, to, progress, msLeft } = breathingStep(rhythm, joinedAt);
    if (!another) open.setValue(openness(rhythm, now));
    // Nothing moves on the hold.
    if (from === to) return;
    const rest = Animated.timing(open, {
      toValue: to,
      duration: msLeft,
      easing: restOf(curves.inOut, progress),
      useNativeDriver: true,
    });
    const breath = another
      ? Animated.sequence([
          Animated.timing(open, {
            toValue: openness(rhythm, joinedAt),
            duration: durations.fade,
            easing: curves.inOut,
            useNativeDriver: true,
          }),
          rest,
        ])
      : rest;
    breath.start();
    return () => breath.stop();
  }, [index, motion, open, clock, rhythm]);

  const heart = heartSize(size, useTextScale(maxFontScale.breathingPhase));

  return (
    <View style={styles.container}>
      <View
        accessible
        accessibilityLabel={t('emergency.breathing.guide')}
        accessibilityValue={{ text: label }}
        accessibilityRole={Platform.OS === 'ios' ? 'progressbar' : undefined}
        style={[styles.area, { width: size, height: size }]}
      >
        <View style={[styles.flower, motion === 'unknown' && styles.hidden]}>
          <FullPetals size={size} open={open} />
        </View>
        <View style={[styles.heart, { width: heart, height: heart, borderRadius: heart / 2 }]}>
          <Text maxFontSizeMultiplier={maxFontScale.breathingPhase} style={styles.phase}>
            {label}
          </Text>
          <Text
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            maxFontSizeMultiplier={maxFontScale.breathingCount}
            style={styles.count}
          >
            {shown.secondsLeft}
          </Text>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    alignItems: 'center',
  },
  area: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  flower: {
    position: 'absolute',
  },
  // For the moment it takes to know whether the flower breathes or stays open.
  hidden: {
    opacity: 0,
  },
  // Over the petals, so that the text is always on a plain background.
  heart: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  phase: {
    ...typography.breathingPhase,
    textAlign: 'center',
    color: colors.text,
  },
  count: {
    ...typography.breathingCount,
    color: colors.text,
  },
}));
