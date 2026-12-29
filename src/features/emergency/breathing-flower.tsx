import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { breathingStep, countdownMs, type BreathingPhase } from '@/domain/urge';
import { useClock, useTickClock } from '@/features/clock/clock-context';
import { sameFields } from '@/features/clock/minute-clock';
import {
  diskSize,
  FLOWER_CLOSED,
  FLOWER_PATH,
  FLOWER_STROKE,
} from '@/features/emergency/breathing-drawing';
import { useKeepScreenOn } from '@/features/emergency/keep-screen-on';
import { breathingLabel } from '@/features/emergency/labels';
import { useInView, useMotion } from '@/features/shared/use-motion';
import { curves, restOf } from '@/ui/motion';
import { PetalsDrawing } from '@/ui/petals-drawing';
import { maxFontScale, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// How open the flower is, from the start to the end of each phase.
const OPENING: Record<BreathingPhase, readonly [number, number]> = {
  inhale: [0, 1],
  hold: [1, 1],
  exhale: [1, 0],
};

function opening(elapsed: number): number {
  const { phase, progress } = breathingStep(elapsed);
  const [from, to] = OPENING[phase];
  return from + (to - from) * curves.inOut(progress);
}

// Module-level selectors, so the clock subscriptions stay the same from one render to the next.
function shownStep(elapsed: number) {
  const { phase, secondsLeft } = breathingStep(elapsed);
  return { phase, secondsLeft };
}

function phaseIndex(elapsed: number): number {
  return breathingStep(elapsed).index;
}

// The exercise lasts as long as the countdown. The flower goes on after it, but no longer keeps the
// screen on: a phone put down would stay lit for good.
function isRunning(elapsed: number): boolean {
  return countdownMs(elapsed) > 0;
}

// The flower opens on the inhale, stays open on the hold and closes on the exhale, on the screen's
// elapsed clock. With reduce motion on, it stays open and only the text changes.
//
// Screen readers hear the rhythm once when the screen opens. After that, the phase is the value
// of the breathing guide, read again as it changes only while the guide has focus: iOS re-reads a
// focused element that updates frequently, which the progress bar role gives it, and TalkBack
// re-reads the focused element when its description changes. React Native has no accessibility
// focus event to do more.
export function BreathingFlower({ size }: { size: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const motion = useMotion();
  const clock = useTickClock();
  const shown = useClock(shownStep, sameFields);
  const index = useClock(phaseIndex);
  const [open] = useState(() => new Animated.Value(opening(clock.exactNow())));
  const [rhythm] = useState(() => t('emergency.breathing.rhythm'));
  const label = breathingLabel(t, shown.phase);
  const running = useClock(isRunning);
  useKeepScreenOn(useInView() && running);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(rhythm);
  }, [rhythm]);

  // Starts again at each phase and each time the screen is back in view, from where the elapsed time
  // puts it: an animation that was stopped meanwhile would otherwise lag behind the text. The screen
  // comes back between two ticks, so the time is read then and not taken from the last one. It then
  // moves along the rest of the curve, as if it had never stopped.
  useEffect(() => {
    if (motion === 'still') open.setValue(1);
    if (motion !== 'moving') return;
    const now = clock.exactNow();
    const step = breathingStep(now);
    const [from, to] = OPENING[step.phase];
    open.setValue(opening(now));
    // Nothing moves on the hold.
    if (from === to) return;
    const animation = Animated.timing(open, {
      toValue: to,
      duration: step.msLeft,
      easing: restOf(curves.inOut, step.progress),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [index, motion, open, clock]);

  const disk = diskSize(useTextScale(maxFontScale.breathingPhase));

  return (
    <View style={styles.container}>
      <View
        accessible
        accessibilityLabel={t('emergency.breathing.guide')}
        accessibilityValue={{ text: label }}
        accessibilityRole={Platform.OS === 'ios' ? 'progressbar' : undefined}
        style={[styles.area, { width: size, height: size }]}
      >
        <Animated.View
          style={[
            styles.flower,
            motion === 'unknown' && styles.hidden,
            { transform: openness(open) },
          ]}
        >
          <PetalsDrawing
            path={FLOWER_PATH}
            strokeWidth={FLOWER_STROKE}
            color={colors.breath}
            size={size}
          />
        </Animated.View>
        <View style={[styles.disk, { width: disk, height: disk, borderRadius: disk / 2 }]}>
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

function openness(open: Animated.Value) {
  const between = <T extends number | string>(closed: T, opened: T) =>
    open.interpolate({ inputRange: [0, 1], outputRange: [closed, opened] });
  return [
    { scale: between<number>(FLOWER_CLOSED.scale, 1) },
    { rotate: between<string>(FLOWER_CLOSED.turn, '0deg') },
  ];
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
  // Over the lines, so that the text is always on a plain background.
  disk: {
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
