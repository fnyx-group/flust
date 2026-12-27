import { Animated } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { DrawingRoom } from '@/ui/drawing-room';
import { LOOP_BOX, LOOP_SHRINK, LOOP_TURN, loopPath, type Loop } from '@/ui/loop';
import { inDegrees, turning } from '@/ui/motion';

type LoopRoomProps = {
  loop: Loop;
  color: string;
  // The side of the drawing where there is room for it, in points.
  size: number;
  // A share of a turn, from 0 to 1 and again. Without one, the drawing is still.
  phase?: Animated.AnimatedModulo;
};

// 1.24 points on the welcome screen, and half of it in the journal.
const LINE_WIDTH = 9.2;

// Smaller, its lines melt into a flat shape.
export const LEAST_LOOP = 120;

const CORNER = -LOOP_BOX / 2;

// The turn is the fastest while the size does not change, so that one of them always moves.
const TURNING = inDegrees(turning((angle) => LOOP_TURN * Math.sin(angle)));
const SHRINKING = turning((angle) => 1 - (LOOP_SHRINK * (1 - Math.cos(angle))) / 2);

// The loop in the room that the texts leave it (docs/decisions/0067-line-drawings.md).
export function LoopRoom({ loop, color, size, phase }: LoopRoomProps) {
  return (
    <DrawingRoom most={size} least={LEAST_LOOP}>
      {(side) => (
        <Animated.View
          style={
            phase !== undefined && {
              transform: [
                { rotate: phase.interpolate(TURNING) },
                { scale: phase.interpolate(SHRINKING) },
              ],
            }
          }
        >
          <LoopDrawing loop={loop} color={color} size={side} />
        </Animated.View>
      )}
    </DrawingRoom>
  );
}

export function LoopDrawing({ loop, color, size }: Omit<LoopRoomProps, 'phase'>) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={[CORNER, CORNER, LOOP_BOX, LOOP_BOX].join(' ')}
      accessible={false}
    >
      <Path d={loopPath(loop)} fill="none" stroke={color} strokeWidth={LINE_WIDTH} />
    </Svg>
  );
}
