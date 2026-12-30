import { PixelRatio, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, Path, Use } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// Lines that are drawn again as they move, for the few drawings that do (docs/decisions/
// 0070-lines-that-move.md). react-native-svg fills an image on the processor each time, and two
// things make that several times cheaper:
// - the image has at most two pixels per point, and the screen makes it larger;
// - the lines are no wider than one of its pixels. The system then follows them without computing
//   their outline. Wider lines are drawn twice, side by side.
const MOST_PIXELS = 2;
// A little less than a pixel, since a turned line counts as wider.
const LINE_PIXELS = 0.88;

// The name of the path in its own drawing.
const LINES = 'lines';

type MovingLinesProps = {
  // The path that changes with the drawing, from useAnimatedProps.
  path: { d?: string };
  color: string;
  // On screen, in points.
  width: number;
  height: number;
  // The part of the drawing that fills them, in its own units and in the same proportions.
  box: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  // Where to draw the path again, as transforms in the units of the drawing.
  copies: readonly string[];
};

export function MovingLines({ path, color, width, height, box, copies }: MovingLinesProps) {
  const pixels = PixelRatio.get();
  const share = Math.min(1, MOST_PIXELS / pixels);
  const lineWidth = (LINE_PIXELS * box.width) / (width * share * pixels);
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <View
        style={[
          styles.image,
          { width: width * share, height: height * share, transform: [{ scale: 1 / share }] },
        ]}
      >
        <Svg
          width={width * share}
          height={height * share}
          viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Defs>
            <AnimatedPath
              id={LINES}
              animatedProps={path}
              fill="none"
              stroke={color}
              strokeWidth={lineWidth}
            />
          </Defs>
          {copies.map((transform) => (
            <Use key={transform} href={`#${LINES}`} transform={transform} />
          ))}
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    position: 'absolute',
    transformOrigin: 'top left',
  },
});
