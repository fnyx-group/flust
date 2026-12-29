import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAnimatedProps, useSharedValue } from 'react-native-reanimated';

import { MS_PER_SECOND } from '@/domain/time';
import { breathingStep, countdownMs, type BreathingPhase } from '@/domain/urge';
import { useClock, useTickClock } from '@/features/clock/clock-context';
import { sameFields } from '@/features/clock/minute-clock';
import {
  diskSize,
  PETAL_SHADE,
  PETAL_TURNS,
  petalCover,
  petalPath,
  petalShape,
} from '@/features/emergency/breathing-drawing';
import { useKeepScreenOn } from '@/features/emergency/keep-screen-on';
import { breathingLabel } from '@/features/emergency/labels';
import { useDrawings } from '@/features/shared/use-drawings';
import { useInView, useMotion } from '@/features/shared/use-motion';
import { MovingLines } from '@/ui/moving-lines';
import { inOut, SLOW_DRAWING } from '@/ui/motion';
import { PETALS_BOX } from '@/ui/petals';
import { maxFontScale, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// How open the flower is, from the start to the end of each phase.
const OPENING: Record<BreathingPhase, readonly [number, number]> = {
  inhale: [0, 1],
  hold: [1, 1],
  exhale: [1, 0],
};

// One phase of the breath, and how far into it the flower is.
type Breath = {
  readonly from: number;
  readonly to: number;
  readonly progress: number;
  readonly seconds: number;
};

const OPEN: Breath = { from: 1, to: 1, progress: 1, seconds: 0 };

function breathAt(elapsed: number): Breath {
  const { phase, progress, msLeft } = breathingStep(elapsed);
  const [from, to] = OPENING[phase];
  // Nothing moves on the hold.
  if (from === to) return { ...OPEN, from, to };
  return { from, to, progress, seconds: msLeft / (1 - progress) / MS_PER_SECOND };
}

// Slow at both ends.
function openness({ from, to, progress }: Breath): number {
  'worklet';
  return from + (to - from) * inOut(progress);
}

const BOX = { x: -PETALS_BOX / 2, y: -PETALS_BOX / 2, width: PETALS_BOX, height: PETALS_BOX };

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
  const [first] = useState(() => (motion === 'still' ? OPEN : breathAt(clock.exactNow())));
  const breath = useSharedValue(first);
  const petals = useAnimatedProps(() => ({ d: petalPath(openness(breath.get())) }));
  const shape = useAnimatedProps(() => ({ d: petalShape(openness(breath.get())) }));
  const cover = useAnimatedProps(() => {
    const open = openness(breath.get());
    return { d: petalShape(open), fillOpacity: petalCover(open) };
  });
  const [rhythm] = useState(() => t('emergency.breathing.rhythm'));
  const label = breathingLabel(t, shown.phase);
  const running = useClock(isRunning);
  useKeepScreenOn(useInView() && running);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(rhythm);
  }, [rhythm]);

  const next = useCallback(
    (seconds: number) => {
      'worklet';
      const before = breath.get();
      if (before.progress >= 1) return null;
      const progress = Math.min(1, before.progress + seconds / before.seconds);
      breath.set({ ...before, progress });
      return progress < 1 ? SLOW_DRAWING : null;
    },
    [breath],
  );
  const start = useDrawings(motion, next);

  // Set again at each phase and each time the screen is back in view, from where the elapsed time
  // puts it: a flower that was stopped meanwhile would otherwise lag behind the text. The screen
  // comes back between two ticks, so the time is read then and not taken from the last one.
  useEffect(() => {
    if (motion === 'still') breath.set(OPEN);
    if (motion !== 'moving') return;
    breath.set(breathAt(clock.exactNow()));
    start();
  }, [index, motion, breath, clock, start]);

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
        <View style={[styles.flower, motion === 'unknown' && styles.hidden]}>
          <MovingLines
            path={petals}
            color={colors.breath}
            width={size}
            height={size}
            box={BOX}
            copies={PETAL_TURNS}
            under={{ shape, cover, shade: PETAL_SHADE }}
          />
        </View>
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
