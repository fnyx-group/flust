import { memo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Defs, Path, Use } from 'react-native-svg';

import {
  closedShare,
  imageSize,
  OUTLINE,
  OUTLINE_BOX,
  outerSize,
  outerTurn,
  petalFills,
} from '@/features/emergency/breathing-drawing';
import { useTheme } from '@/ui/theme-context';

const OPEN = petalFills(1);
const CLOSED = petalFills(0);

const VIEW_BOX = [-OUTLINE_BOX / 2, -OUTLINE_BOX / 2, OUTLINE_BOX, OUTLINE_BOX].join(' ');

// The share of the closed image is a curve, which the native driver follows in straight lines.
const STEPS = Array.from({ length: 11 }, (_, step) => step / 10);

type FullPetalsProps = {
  size: number;
  // From 0, closed, to 1, open. The native driver moves it.
  open: Pick<Animated.AnimatedInterpolation<number>, 'interpolate'>;
};

// The petals of the breathing flower, without its heart. The system draws two still images once, the
// open flower and the closed one, and only turns them, resizes them and blends them as `open` moves:
// nothing is drawn again (docs/decisions/0070-lines-that-move.md). Decoration: the words in the heart
// say the breath. It is rendered once, so that the seconds that change there never touch it.
export const FullPetals = memo(function FullPetals({ size, open }: FullPetalsProps) {
  const between = (at: (open: number) => number) =>
    open.interpolate({ inputRange: [0, 1], outputRange: [at(0), at(1)], extrapolate: 'clamp' });
  const rotate = open.interpolate({
    inputRange: [0, 1],
    outputRange: [inDegrees(outerTurn(0)), inDegrees(outerTurn(1))],
    extrapolate: 'clamp',
  });
  const opacity = open.interpolate({
    inputRange: STEPS,
    outputRange: STEPS.map(closedShare),
    extrapolate: 'clamp',
  });
  // Each one is drawn at the size it has when it shows alone, where it is the sharpest. An even number
  // of points gives the two the same center on the pixels of the screen.
  const whole = imageSize(size);
  const image = (at: number) => 2 * Math.round((whole * outerSize(at)) / 2);
  const resized = (at: number) => between((now) => (whole * outerSize(now)) / image(at));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ width: size, height: size }}
    >
      <Animated.View style={[styles.centered, { transform: [{ rotate }, { scale: resized(1) }] }]}>
        <Petals fills={OPEN} size={image(1)} />
      </Animated.View>
      <Animated.View
        style={[styles.centered, { opacity, transform: [{ rotate }, { scale: resized(0) }] }]}
      >
        <Petals fills={CLOSED} size={image(0)} />
      </Animated.View>
    </View>
  );
});

const inDegrees = (angle: number) => `${((angle * 180) / Math.PI).toFixed(3)}deg`;

type PetalsProps = { fills: typeof OPEN; size: number };

function Petals({ fills, size }: PetalsProps) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox={VIEW_BOX} accessible={false}>
      <Defs>
        <Path id="outline" d={OUTLINE} />
      </Defs>
      {fills.map(({ share, transform }) => (
        <Use
          key={share}
          href="#outline"
          transform={transform}
          fill={blend(colors.breath, colors.breathEdge, share)}
        />
      ))}
    </Svg>
  );
}

// From one color of the theme to another.
function blend(from: string, to: string, share: number): string {
  const parts = [1, 3, 5].map((at) => {
    const [start, end] = [from, to].map((color) => parseInt(color.slice(at, at + 2), 16));
    const part = Math.round((start ?? 0) + ((end ?? 0) - (start ?? 0)) * share);
    return part.toString(16).padStart(2, '0');
  });
  return `#${parts.join('')}`;
}

const styles = StyleSheet.create({
  centered: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
