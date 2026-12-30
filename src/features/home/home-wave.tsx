import { useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useAnimatedProps } from 'react-native-reanimated';

import type { Journey } from '@/domain/journey';
import { rankProgress, type RankId } from '@/domain/ranks';
import { totalCleanDays } from '@/domain/streak';
import { useClock } from '@/features/clock/clock-context';
import { homeSpacing } from '@/features/home/home-fit';
import { useLivingWave } from '@/features/shared/use-living-wave';
import { useMotion } from '@/features/shared/use-motion';
import { spacing } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { WAVE_WIDTH, waveLines, wavePath } from '@/ui/wave';
import { WaveDrawing } from '@/ui/wave-drawing';
import { homeWave } from '@/ui/wave-motion';

// The highest moments of the wave go into the space around it, up to the counter and down to the line
// over the rows.
const ABOVE = homeSpacing.middleGap;
const BELOW = homeSpacing.middlePadding;

type HomeWaveProps = { journey: Journey; unlockedRanks: readonly RankId[]; height: number };

// From one edge of the screen to the other. Decoration: its lines grow denser with the ranks, but
// the row under it is what says them.
//
// The lines part under a finger. The view only listens to the touches and never asks to answer
// them, so the scroll of home starts as anywhere else. On Android, the scroll then takes the touch away
// and the lines close. On iOS, it may leave it, and the lines follow the finger until it is lifted.
export function HomeWave({ journey, unlockedRanks, height }: HomeWaveProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  // Never 0, which it can be for a moment: the drawing divides by it.
  const width = Math.max(1, useWindowDimensions().width);
  const ranks = useClock(
    (now) => rankProgress(unlockedRanks, totalCleanDays(journey, now)).unlocked.length,
  );
  const { wave, touch } = useLivingWave(useMotion());

  const point = width / WAVE_WIDTH;
  const lines = waveLines(ranks, height);
  const whole = ABOVE + height + BELOW;
  const drawn = whole / point;
  const path = useAnimatedProps(() => {
    const { moved, press } = wave.get();
    return { d: wavePath({ lines, height: drawn }, homeWave(moved, drawn / 2), press) };
  });

  const follow = ({ nativeEvent: { locationX, locationY } }: GestureResponderEvent) =>
    touch({ x: locationX / point, y: (ABOVE + locationY - whole / 2) / point });
  const leave = () => touch(null);

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="box-only"
      onTouchStart={follow}
      onTouchMove={follow}
      onTouchEnd={leave}
      onTouchCancel={leave}
      style={[styles.sea, { height }]}
    >
      <View style={styles.drawing}>
        <WaveDrawing path={path} color={colors.wave} width={width} height={whole} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  sea: {
    marginHorizontal: -spacing.screen,
  },
  drawing: {
    position: 'absolute',
    top: -ABOVE,
  },
}));
