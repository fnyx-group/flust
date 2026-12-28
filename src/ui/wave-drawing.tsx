import { useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { WAVE_MARGIN, WAVE_WIDTH, wavePath } from '@/ui/wave';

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
