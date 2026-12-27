import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { spacing } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';
import { WAVE_WIDTH, wavePath } from '@/ui/wave';

// 0.92 points on a screen as wide as the boards.
const LINE_WIDTH = 9.2;

type WaveBandProps = {
  height: number;
  lines: number;
  // For a card, how far it is from each edge of the screen. The card has the padding of the screen.
  inset?: number;
};

// A wave that does not move, from one edge of the screen or of a card to the other. Decoration.
export function WaveBand({ height, lines, inset = 0 }: WaveBandProps) {
  const { colors } = useTheme();
  const width = useWindowDimensions().width - 2 * inset;
  const drawnHeight = Math.round((height * WAVE_WIDTH) / width);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.sea, { height }]}
    >
      <Svg
        width={width}
        height={height}
        viewBox={`0 0 ${WAVE_WIDTH} ${drawnHeight}`}
        accessible={false}
      >
        <Path
          d={wavePath(lines, drawnHeight)}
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
    marginHorizontal: -spacing.screen,
    overflow: 'hidden',
  },
});
