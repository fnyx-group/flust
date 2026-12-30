import { Animated, StyleSheet, View } from 'react-native';

import { useFollowing } from '@/features/exercises/use-following';
import { StillLines } from '@/ui/still-lines';
import { useTheme } from '@/ui/theme-context';

const LIGHT_MS = 350;

// Wider as well: the color alone must not say it.
const LIT_WIDTH = 2;

type LitLinesProps = {
  path: string;
  lit: boolean;
  moves: boolean;
  height: number;
  width?: number;
};

// Lines that light up: two still images, one over the other.
export function LitLines({ path, lit, moves, height, width = height }: LitLinesProps) {
  const { colors } = useTheme();
  const light = useFollowing(lit ? 1 : 0, LIGHT_MS, moves);
  return (
    <View style={{ width, height }}>
      <StillLines path={path} color={colors.outline} width={width} height={height} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: light }]}>
        <StillLines
          path={path}
          color={colors.wave}
          width={width}
          height={height}
          lineWidth={LIT_WIDTH}
        />
      </Animated.View>
    </View>
  );
}
