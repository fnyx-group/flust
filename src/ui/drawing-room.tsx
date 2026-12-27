import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

type DrawingRoomProps = {
  // The side of the drawing where there is room for it, in points.
  most: number;
  // Smaller, it is not drawn.
  least: number;
  children: (side: number) => ReactNode;
};

// Takes the height that the texts around it leave, up to its size, and shows the drawing as large as
// it fits there, or not at all. Decoration.
export function DrawingRoom({ most, least, children }: DrawingRoomProps) {
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const side = Math.floor(Math.min(most, room.width, room.height));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent }) => {
        const { width, height } = nativeEvent.layout;
        setRoom({ width, height });
      }}
      style={[styles.room, { maxHeight: most }]}
    >
      {side >= least && <View style={styles.drawing}>{children(side)}</View>}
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
