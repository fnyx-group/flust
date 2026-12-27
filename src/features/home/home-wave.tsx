import { Animated, useWindowDimensions, View } from 'react-native';

import type { Journey } from '@/domain/journey';
import { rankProgress, type RankId } from '@/domain/ranks';
import { totalCleanDays } from '@/domain/streak';
import { useClock } from '@/features/clock/clock-context';
import { useSwell } from '@/features/shared/use-swell';
import { inDegrees, turning } from '@/ui/motion';
import { boardWidth, spacing } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { waveLines } from '@/ui/wave';
import { useWaveFrame, WaveDrawing } from '@/ui/wave-drawing';

// The swell slides, leans and sinks by a little, in points on a screen as wide as the boards. The
// slide and the lean are largest when the wave is halfway down, so that one of them always moves and
// nothing stops at a turn. The slide is less than what the lines have past the edges.
const SLIDE = 12;
const LEAN = 0.8;
const SINK = 3;
const FLATTEN = 0.1;
// From 0 at rest to 1, and back.
const low = (angle: number) => (1 - Math.cos(angle)) / 2;
const LEANING = inDegrees(turning((angle) => LEAN * Math.sin(angle)));
const FLATTENING = turning((angle) => 1 - FLATTEN * low(angle));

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
  const frame = useWaveFrame();
  const swell = useSwell();
  const board = width / boardWidth;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.sea, { height }]}
    >
      <Animated.View
        style={{
          ...frame,
          transform: [
            {
              translateX: swell.interpolate(turning((angle) => SLIDE * board * Math.sin(angle))),
            },
            { translateY: swell.interpolate(turning((angle) => SINK * board * low(angle))) },
            { rotate: swell.interpolate(LEANING) },
            { scaleY: swell.interpolate(FLATTENING) },
          ],
        }}
      >
        <WaveDrawing lines={waveLines(ranks, height)} height={height} color={colors.wave} />
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  sea: {
    marginHorizontal: -spacing.screen,
  },
}));
