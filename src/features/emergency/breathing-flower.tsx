import { useCallback, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAnimatedProps, useSharedValue } from 'react-native-reanimated';

import { breathingStep, type RhythmId } from '@/domain/breathing';
import { MS_PER_SECOND } from '@/domain/time';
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
import { breathingLabel, spokenRhythm } from '@/features/emergency/labels';
import { useDrawings } from '@/features/shared/use-drawings';
import { useMotion } from '@/features/shared/use-motion';
import { MovingLines } from '@/ui/moving-lines';
import { inOut, SLOW_DRAWING } from '@/ui/motion';
import { PETALS_BOX } from '@/ui/petals';
import { maxFontScale, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// One phase of the breath, how open the flower is at its start and at its end, and how far into it
// the flower is.
type Breath = {
  readonly from: number;
  readonly to: number;
  readonly progress: number;
  readonly seconds: number;
};

const OPEN: Breath = { from: 1, to: 1, progress: 1, seconds: 0 };

function breathAt(rhythm: RhythmId, elapsed: number): Breath {
  const { from, to, progress, msLeft } = breathingStep(rhythm, elapsed);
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
  // The same for as long as the flower is mounted: another rhythm starts another breath.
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
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const motion = useMotion();
  const clock = useTickClock();
  const steps = useMemo(() => stepsOf(rhythm), [rhythm]);
  const shown = useClock(steps.shown, sameFields);
  const index = useClock(steps.index);
  const [first] = useState(() => (motion === 'still' ? OPEN : breathAt(rhythm, clock.exactNow())));
  const breath = useSharedValue(first);
  const petals = useAnimatedProps(() => ({ d: petalPath(openness(breath.get())) }));
  const shape = useAnimatedProps(() => ({ d: petalShape(openness(breath.get())) }));
  const cover = useAnimatedProps(() => {
    const open = openness(breath.get());
    return { d: petalShape(open), fillOpacity: petalCover(open) };
  });
  const [spoken] = useState(() => spokenRhythm(t, rhythm));
  const label = breathingLabel(t, shown.phase);

  useEffect(() => {
    // Queued, since the focus also moves as the list of rhythms closes.
    if (known) AccessibilityInfo.announceForAccessibilityWithOptions(spoken, { queue: true });
  }, [known, spoken]);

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
    breath.set(breathAt(rhythm, clock.exactNow()));
    start();
  }, [index, motion, breath, clock, rhythm, start]);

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
