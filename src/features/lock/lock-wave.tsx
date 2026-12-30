import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';

import { useLivingWave } from '@/features/shared/use-living-wave';
import { useLockMotion } from '@/features/shared/use-motion';
import { spacing } from '@/ui/theme';
import { sheetFor, wavePaths } from '@/ui/wave';
import { WaveDrawing } from '@/ui/wave-drawing';
import { HOME_SHARES, lockWave } from '@/ui/wave-motion';

const MOST_HEIGHT = 280;
// Lower, nothing is drawn: the veils would melt into a flat strip.
const LEAST_HEIGHT = 96;
// Its highest moments stay this far from the texts and the buttons.
const CLEAR = spacing.s;

// The room it last had. The lock screen takes the place of the cover with the same room: with its
// height known, its first drawing already has the wave, which would otherwise go away for a moment.
let lastRoom = 0;

// From one edge of the screen to the other, in the height that the texts and the buttons leave.
// Decoration: it says nothing of the person.
//
// The cover hides flust with its first drawing, and its wave, which is still, comes with the next.
export function LockWave({ covered = false }: { covered?: boolean }) {
  const [room, setRoom] = useState(covered ? 0 : lastRoom);
  const height = Math.min(MOST_HEIGHT, Math.floor(room) - 2 * CLEAR);
  return (
    <View
      testID="lock-wave"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent }) => {
        lastRoom = nativeEvent.layout.height;
        setRoom(lastRoom);
      }}
      pointerEvents="none"
      style={styles.room}
    >
      {height >= LEAST_HEIGHT && <MovingWave covered={covered} height={height} />}
    </View>
  );
}

function MovingWave({ covered, height }: { covered: boolean; height: number }) {
  // Never 0, which it can be for a moment: the drawing divides by it.
  const width = Math.max(1, useWindowDimensions().width);
  const motion = useLockMotion();
  const { wave } = useLivingWave(covered ? 'paused' : motion);
  const sheet = sheetFor({ width, height }, [HOME_SHARES]);
  const paths = useDerivedValue(() => wavePaths(sheet, lockWave(wave.get().moved), []));
  return (
    <View style={styles.drawing}>
      <WaveDrawing paths={paths} width={width} height={height} />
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
    marginHorizontal: -spacing.screen,
  },
  // Out of the flow, for the same reason.
  drawing: {
    position: 'absolute',
  },
});
