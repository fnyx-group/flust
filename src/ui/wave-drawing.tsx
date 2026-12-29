import type { ComponentProps } from 'react';

import { MovingLines } from '@/ui/moving-lines';
import { WAVE_UNIT, WAVE_WIDTH } from '@/ui/wave';

// 0.92 points on a screen as wide as the boards: two lines of half a point, one over the other.
const COPIES = ['translate(0 -2.1)', 'translate(0 2.1)'];

type WaveDrawingProps = Pick<
  ComponentProps<typeof MovingLines>,
  'path' | 'color' | 'width' | 'height'
>;

// The lines of a wave, from one edge of the screen to the other.
export function WaveDrawing({ path, color, width, height }: WaveDrawingProps) {
  const box = {
    x: 0,
    y: 0,
    width: WAVE_WIDTH * WAVE_UNIT,
    height: (WAVE_WIDTH * WAVE_UNIT * height) / width,
  };
  return (
    <MovingLines
      path={path}
      color={color}
      width={width}
      height={height}
      box={box}
      copies={COPIES}
    />
  );
}
