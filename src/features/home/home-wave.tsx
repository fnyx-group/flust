import { useEffect, useState } from 'react';
import { Animated, Easing, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Journey } from '@/domain/journey';
import { rankProgress, type RankId } from '@/domain/ranks';
import { totalCleanDays } from '@/domain/streak';
import { useClock } from '@/features/clock/clock-context';
import { useMotion } from '@/features/shared/use-motion';
import { boardWidth, spacing } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { WAVE_MARGIN, WAVE_WIDTH, waveLines, wavePath } from '@/ui/wave';

const DRAWN_WIDTH = WAVE_MARGIN.left + WAVE_WIDTH + WAVE_MARGIN.right;

// 0.92 points on a screen as wide as the boards.
const LINE_WIDTH = 9.2;

// The swell goes from one side to the other in 7 seconds, twice each way, then rests.
const HALF_SWING_MS = 7_000;
const SWINGS = [1, -1, 1, -1, 0];

// How far it slides on each side, in points on a screen as wide as the boards: less than what the
// lines have past the edges.
const SLIDE = 12;

type HomeWaveProps = { journey: Journey; unlockedRanks: readonly RankId[]; height: number };

// From one edge of the screen to the other. Decoration: its lines grow denser with the ranks, but
// the row under it is what says them.
export function HomeWave({ journey, unlockedRanks, height }: HomeWaveProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const ranks = useClock(
    (now) => rankProgress(unlockedRanks, totalCleanDays(journey, now)).unlocked.length,
  );
  const lines = waveLines(ranks, height);
  const swell = useSwell();
  const unit = width / WAVE_WIDTH;
  const slide = SLIDE * (width / boardWidth);
  const drawnHeight = Math.round(height / unit);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.sea, { height }]}
    >
      <Animated.View
        style={{
          width: DRAWN_WIDTH * unit,
          marginLeft: -WAVE_MARGIN.left * unit,
          transform: [
            { translateX: swell.interpolate({ inputRange: SIDES, outputRange: [-slide, slide] }) },
            { scaleY: swell.interpolate({ inputRange: SIDES, outputRange: [0.9, 1] }) },
          ],
        }}
      >
        <Svg
          width={DRAWN_WIDTH * unit}
          height={height}
          viewBox={`${-WAVE_MARGIN.left} 0 ${DRAWN_WIDTH} ${drawnHeight}`}
          accessible={false}
        >
          <Path
            d={wavePath(lines, drawnHeight)}
            fill="none"
            stroke={colors.wave}
            strokeWidth={LINE_WIDTH}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

const SIDES = [-1, 1];

// From -1 to 1, and 0 at rest. The native driver moves a drawing that is already an image. It stops
// by itself after half a minute, for the battery, and starts again when home comes back in view.
function useSwell(): Animated.Value {
  const motion = useMotion();
  const [swell] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (motion === 'still') swell.setValue(0);
    if (motion !== 'moving') return;
    const swings = Animated.sequence(
      SWINGS.map((toValue) =>
        Animated.timing(swell, {
          toValue,
          duration: HALF_SWING_MS,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ),
    );
    swings.start();
    return () => swings.stop();
  }, [motion, swell]);
  return swell;
}

const useStyles = makeStyles(() => ({
  sea: {
    marginHorizontal: -spacing.screen,
  },
}));
