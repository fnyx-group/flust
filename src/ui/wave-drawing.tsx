import { PixelRatio, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from '@/ui/theme-context';
import { WAVE_UNIT, WAVE_WIDTH, type Size } from '@/ui/wave-path';
import { veilNames, veilShade, type VeilName } from '@/ui/wave-shade';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// react-native-svg fills an image on the processor for each drawing, and its cost follows the number
// of pixels: it has two for a point at most, and the screen makes it larger. The veils have no line
// that would show it (docs/decisions/0070-lines-that-move.md).
const MOST_PIXELS = 2;

// Android puts each view on a whole pixel, and the paddings that a wave goes over add up: it can start
// two pixels too far to the right. The drawing goes past both sides of the screen by this many points.
const PAST_EDGE = 2;

type WaveDrawingProps = Size & {
  // From wavePaths or ridePaths.
  paths: SharedValue<readonly string[]>;
};

// The veils of a wave, from one edge of the screen to the other.
export function WaveDrawing({ paths, width, height }: WaveDrawingProps) {
  const { veils } = useTheme();
  const share = Math.min(1, MOST_PIXELS / PixelRatio.get());
  const across = WAVE_WIDTH * WAVE_UNIT;
  const point = across / width;
  const wide = width + 2 * PAST_EDGE;
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <View
        style={[
          styles.image,
          { width: wide * share, height: height * share, transform: [{ scale: 1 / share }] },
        ]}
      >
        <Svg
          width={wide * share}
          height={height * share}
          viewBox={`${-PAST_EDGE * point} 0 ${wide * point} ${height * point}`}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Defs>
            {veilNames.map((name) => (
              <LinearGradient
                key={name}
                id={name}
                gradientUnits="userSpaceOnUse"
                x1={0}
                y1={0}
                x2={across}
                y2={0}
              >
                {veilShade(veils, name).map(({ at, color, opacity }) => (
                  <Stop key={at} offset={at} stopColor={color} stopOpacity={opacity} />
                ))}
              </LinearGradient>
            ))}
          </Defs>
          {veilNames.map((name, index) => (
            <Veil key={name} name={name} index={index} paths={paths} />
          ))}
        </Svg>
      </View>
    </View>
  );
}

type VeilProps = Pick<WaveDrawingProps, 'paths'> & { name: VeilName; index: number };

function Veil({ paths, name, index }: VeilProps) {
  const path = useAnimatedProps(() => ({ d: paths.get()[index] ?? '' }));
  return <AnimatedPath animatedProps={path} fill={`url(#${name})`} />;
}

const styles = StyleSheet.create({
  image: {
    position: 'absolute',
    left: -PAST_EDGE,
    transformOrigin: 'top left',
  },
});
