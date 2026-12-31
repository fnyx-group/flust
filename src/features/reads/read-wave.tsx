import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';

import { useLivingWave } from '@/features/shared/use-living-wave';
import { useMotion, type Motion } from '@/features/shared/use-motion';
import { spacing } from '@/ui/theme';
import { READ_SHARES, READ_WAVE_STILL_AT, readWave, type ReadWaveName } from '@/ui/read-waves';
import { bentWavePaths, sheetFor } from '@/ui/wave';
import { WaveDrawing } from '@/ui/wave-drawing';

const MOST_HEIGHT = 236;
// It keeps this height, and the text scrolls.
export const LEAST_WAVE = 120;

type ReadWaveProps = {
  name: ReadWaveName;
  // Whether its text is the one in view.
  inView: boolean;
};

// Over a text, from one edge of its page to the other, in the height that the text leaves.
// Decoration: the text says it all.
export function ReadWave({ name, inView }: ReadWaveProps) {
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const motion = useMotion();
  const height = Math.min(MOST_HEIGHT, Math.floor(room.height));
  return (
    <View
      testID={`read-wave-${name}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout)}
      pointerEvents="none"
      style={styles.room}
    >
      {/* Until it is known whether it may move: either picture would jump to the other. */}
      {height > 0 && room.width > 0 && motion !== 'unknown' && (
        <BentWave
          name={name}
          motion={motion === 'moving' && !inView ? 'paused' : motion}
          width={room.width}
          height={height}
        />
      )}
    </View>
  );
}

type BentWaveProps = { name: ReadWaveName; motion: Motion; width: number; height: number };

function BentWave({ name, motion, width, height }: BentWaveProps) {
  const { wave } = useLivingWave(motion, { stillAt: READ_WAVE_STILL_AT });
  const sheet = sheetFor({ width, height }, READ_SHARES);
  const paths = useDerivedValue(() => bentWavePaths(sheet, readWave(name, wave.get().moved)));
  return (
    <View style={styles.drawing}>
      <WaveDrawing paths={paths} width={width} height={height} />
    </View>
  );
}

const styles = StyleSheet.create({
  // What is left over the highest wave goes above it, so that it stays close to its text.
  room: {
    flexGrow: 1,
    minHeight: LEAST_WAVE,
    maxHeight: MOST_HEIGHT,
    marginTop: 'auto',
    marginHorizontal: -spacing.screen,
  },
  // Out of the flow, so that the room does not depend on what is drawn in it.
  drawing: {
    position: 'absolute',
  },
});
