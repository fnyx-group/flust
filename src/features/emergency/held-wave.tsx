import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useAnimatedProps } from 'react-native-reanimated';

import { useLivingWave } from '@/features/shared/use-living-wave';
import { useMotion, type Motion } from '@/features/shared/use-motion';
import { spacing } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';
import { NO_PRESS, WAVE_WIDTH, wavePath } from '@/ui/wave';
import { WaveDrawing } from '@/ui/wave-drawing';
import { SETTLES_SECONDS, settlingWave } from '@/ui/wave-motion';

const MOST_LINES = 42;
// Closer, they melt into a flat shape once they are parallel.
const POINTS_PER_LINE = 5;

const MOST_HEIGHT = 340;
// Lower, nothing is drawn: large text takes the room.
const LEAST_HEIGHT = 100;

// It goes this long at a speed that takes twice as many drawings. After that, even its quickest
// points go by less than a point between two of the slower ones.
const FAST_SECONDS = 5;

// A wave from one edge of the screen to the other, in the height that the texts leave, that arrives
// agitated and calms down. Decoration: it says nothing of the person.
export function HeldWave() {
  const [room, setRoom] = useState(0);
  const motion = useMotion();
  const height = Math.min(MOST_HEIGHT, Math.floor(room));
  // Until it is known whether it may move: either picture would jump to the other.
  const shown = height >= LEAST_HEIGHT && motion !== 'unknown';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.height)}
      pointerEvents="none"
      style={styles.room}
    >
      {shown && <SettlingWave motion={motion} height={height} />}
    </View>
  );
}

function SettlingWave({ motion, height }: { motion: Motion; height: number }) {
  const { colors } = useTheme();
  // Never 0, which it can be for a moment: the drawing divides by it.
  const width = Math.max(1, useWindowDimensions().width);
  const { wave } = useLivingWave(motion, {
    arrivesMoving: true,
    stillAt: SETTLES_SECONDS,
    fastUntil: FAST_SECONDS,
  });
  const lines = Math.min(MOST_LINES, Math.floor(height / POINTS_PER_LINE));
  const drawn = (height * WAVE_WIDTH) / width;
  const path = useAnimatedProps(() => ({
    d: wavePath({ lines, height: drawn }, settlingWave(wave.get().moved, drawn), NO_PRESS),
  }));
  return (
    <View style={styles.drawing}>
      <WaveDrawing path={path} color={colors.wave} width={width} height={height} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Without a height of its own, so that it never makes the texts scroll.
  room: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    justifyContent: 'center',
    maxHeight: MOST_HEIGHT,
    marginHorizontal: -spacing.screen,
  },
  // Out of the flow, for the same reason.
  drawing: {
    position: 'absolute',
  },
});
