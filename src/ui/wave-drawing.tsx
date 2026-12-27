import { useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { spacing } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { WAVE_MARGIN, WAVE_WIDTH, waveLines, wavePath } from '@/ui/wave';

const DRAWN_WIDTH = WAVE_MARGIN.left + WAVE_WIDTH + WAVE_MARGIN.right;

// 0.92 points on a screen as wide as the boards.
const LINE_WIDTH = 9.2;

type WaveDrawingProps = { lines: number; height: number; color: string };

// The place of a WaveDrawing in a view as wide as the screen: it goes past both edges.
export function useWaveFrame(): { width: number; marginLeft: number } {
  const unit = useWindowDimensions().width / WAVE_WIDTH;
  return { width: DRAWN_WIDTH * unit, marginLeft: -WAVE_MARGIN.left * unit };
}

// The lines of a wave, in a view that has the frame above.
export function WaveDrawing({ lines, height, color }: WaveDrawingProps) {
  const unit = useWindowDimensions().width / WAVE_WIDTH;
  const drawnHeight = Math.round(height / unit);
  return (
    <Svg
      width={DRAWN_WIDTH * unit}
      height={height}
      viewBox={`${-WAVE_MARGIN.left} 0 ${DRAWN_WIDTH} ${drawnHeight}`}
      accessible={false}
    >
      <Path d={wavePath(lines, drawnHeight)} fill="none" stroke={color} strokeWidth={LINE_WIDTH} />
    </Svg>
  );
}

type StillWaveProps = {
  height: number;
  // As many as its height can hold without one.
  lines?: number;
  // That of the waves without one.
  color?: string;
  // For a card, how far it is from each edge of the screen. The card has the padding of the screen.
  inset?: number;
};

// A wave that stays still, from one edge of a Screen or of a card to the other. Decoration: hidden
// from screen readers. Nothing of it goes past those edges, which show when the screen slides.
export function StillWave({ height, lines, color, inset = 0 }: StillWaveProps) {
  const { colors } = useTheme();
  const styles = useStyles();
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
          d={wavePath(lines ?? waveLines(Infinity, height), drawnHeight)}
          fill="none"
          stroke={color ?? colors.wave}
          strokeWidth={LINE_WIDTH}
        />
      </Svg>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  sea: {
    marginHorizontal: -spacing.screen,
    overflow: 'hidden',
  },
}));
