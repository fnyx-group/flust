import { Animated, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Journey } from '@/domain/journey';
import { rankProgress, type RankId } from '@/domain/ranks';
import { totalCleanDays } from '@/domain/streak';
import { useClock } from '@/features/clock/clock-context';
import { useSwell } from '@/features/shared/use-swell';
import { inDegrees, turning } from '@/ui/motion';
import { boardWidth, spacing } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { WAVE_MARGIN, WAVE_WIDTH, waveLines, wavePath } from '@/ui/wave';

const DRAWN_WIDTH = WAVE_MARGIN.left + WAVE_WIDTH + WAVE_MARGIN.right;

// 0.92 points on a screen as wide as the boards.
const LINE_WIDTH = 9.2;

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
  const lines = waveLines(ranks, height);
  const swell = useSwell();
  const unit = width / WAVE_WIDTH;
  const board = width / boardWidth;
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
            {
              translateX: swell.interpolate(turning((angle) => SLIDE * board * Math.sin(angle))),
            },
            { translateY: swell.interpolate(turning((angle) => SINK * board * low(angle))) },
            { rotate: swell.interpolate(LEANING) },
            { scaleY: swell.interpolate(FLATTENING) },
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

const useStyles = makeStyles(() => ({
  sea: {
    marginHorizontal: -spacing.screen,
  },
}));
