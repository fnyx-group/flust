import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { leastFlower, reachOf } from '@/features/emergency/breathing-drawing';
import { maxFontScale, spacing } from '@/ui/theme';
import { useTextScale } from '@/ui/use-text-scale';

// On a tablet, where the width would make a flower as large as the screen.
const LARGEST = 440;

type FlowerRoomProps = {
  // How open the flower gets, from 0 to 1.
  opensTo: number;
  children: (size: number) => ReactNode;
};

// Takes the height that the rest of the screen leaves, and holds a flower whose petals, once the most
// open, touch its sides or those of the content. On a low screen, or with large text, it keeps the
// least room for the words in the heart, and the screen scrolls.
export function FlowerRoom({ opensTo, children }: FlowerRoomProps) {
  const { width } = useWindowDimensions();
  const least = leastFlower(useTextScale(maxFontScale.breathingPhase));
  const [room, setRoom] = useState(0);
  const across = Math.min(width - 2 * spacing.screen, room) / (2 * reachOf(opensTo));
  return (
    <View
      testID="flower-room"
      onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout.height)}
      style={[styles.room, { minHeight: least }]}
    >
      {room > 0 && (
        <View style={styles.middle}>
          {children(Math.floor(Math.min(LARGEST, Math.max(least, across))))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  room: {
    flexGrow: 1,
  },
  // Out of the flow, so that the room does not depend on what is drawn in it.
  middle: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
