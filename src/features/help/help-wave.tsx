import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { spacing } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';
import { WAVE_WIDTH, wavePath } from '@/ui/wave';

// Low, so that the first number to call stays near the top.
const HEIGHT = 72;
const LINES = 24;

// 0.92 points on a screen as wide as the boards.
const LINE_WIDTH = 9.2;

// Decoration, from one edge of the screen to the other. It does not move.
export function HelpWave() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const drawnHeight = Math.round((HEIGHT * WAVE_WIDTH) / width);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.sea}
    >
      <Svg
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${WAVE_WIDTH} ${drawnHeight}`}
        accessible={false}
      >
        <Path
          d={wavePath(LINES, drawnHeight)}
          fill="none"
          stroke={colors.wave}
          strokeWidth={LINE_WIDTH}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  sea: {
    height: HEIGHT,
    marginHorizontal: -spacing.screen,
    overflow: 'hidden',
  },
});
