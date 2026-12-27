import { useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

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

// Takes the height that the texts around it leave, up to its size, and draws the loop as large as
// it fits there, or not at all. Decoration (docs/decisions/0067-line-drawings.md).
export function LoopRoom({ loop, color, size, phase }: LoopRoomProps) {
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const side = Math.floor(Math.min(size, room.width, room.height));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent }) => {
        const { width, height } = nativeEvent.layout;
        setRoom({ width, height });
      }}
      style={[styles.room, { maxHeight: size }]}
    >
      {side >= LEAST_LOOP && (
        <Animated.View
          style={[
            styles.drawing,
            phase !== undefined && {
              transform: [
                { rotate: phase.interpolate(TURNING) },
                { scale: phase.interpolate(SHRINKING) },
              ],
            },
          ]}
        >
          <Svg
            width={side}
            height={side}
            viewBox={[CORNER, CORNER, LOOP_BOX, LOOP_BOX].join(' ')}
            accessible={false}
          >
            <Path d={loopPath(loop)} fill="none" stroke={color} strokeWidth={LINE_WIDTH} />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Without a height of its own, so that it never makes the content scroll.
  room: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Out of the flow: the drawing never holds the room open once the text needs it.
  drawing: {
    position: 'absolute',
  },
});
