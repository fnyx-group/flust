import { useWindowDimensions, View } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';

import { useLivingWave } from '@/features/shared/use-living-wave';
import { useMotion } from '@/features/shared/use-motion';
import { useShortTap } from '@/features/shared/use-short-tap';
import { spacing } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { sheetFor, wavePaths } from '@/ui/wave';
import { WaveDrawing } from '@/ui/wave-drawing';
import { HOME_SHARES, homeWave } from '@/ui/wave-motion';
import { WAVE_WIDTH } from '@/ui/wave-path';

// From one edge of the screen to the other, and never over or under its own height: home keeps the
// texts away from it (homeSpacing). Decoration: it says nothing of the person.
//
// The veils part where they are tapped. A hold, a drag or a scroll does nothing to them, and starts as
// anywhere else (useShortTap).
export function HomeWave({ height }: { height: number }) {
  const styles = useStyles();
  // Never 0, which it can be for a moment: the drawing divides by it.
  const width = Math.max(1, useWindowDimensions().width);
  const { wave, tap } = useLivingWave(useMotion());

  const point = width / WAVE_WIDTH;
  const sheet = sheetFor({ width, height }, [HOME_SHARES]);
  const paths = useDerivedValue(() => {
    const { moved, taps } = wave.get();
    return wavePaths(sheet, homeWave(moved), taps);
  });
  const touches = useShortTap(({ x, y }) => tap({ x: x / point, y: (y - height / 2) / point }));

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="box-only"
      {...touches}
      style={[styles.sea, { height }]}
    >
      <WaveDrawing paths={paths} width={width} height={height} />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  sea: {
    marginHorizontal: -spacing.screen,
  },
}));
