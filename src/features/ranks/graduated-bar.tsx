import { useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Graduation } from '@/features/ranks/graduation';
import { sizes, spacing } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

const GAP = 2;
// Every fifth mark is taller.
const TALL_EVERY = 5;

type GraduatedBarProps = Graduation & { color: string };

// Decorative: the texts around it say the same numbers.
export function GraduatedBar({ marks, filled, color }: GraduatedBarProps) {
  const { colors } = useTheme();
  const width = useWindowDimensions().width - 2 * spacing.screen;
  const height = sizes.graduatedBar;
  const step = (width + GAP) / marks;
  const path = (from: number, to: number) =>
    Array.from({ length: to - from }, (_, offset) => {
      const index = from + offset;
      const tall = (index + 1) % TALL_EVERY === 0;
      const top = tall ? 0 : (height - sizes.graduatedBarMark) / 2;
      return `M${round(index * step)} ${top}h${round(step - GAP)}v${height - 2 * top}h${-round(step - GAP)}Z`;
    }).join('');
  return (
    <Svg
      width={width}
      height={height}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="graduated-bar"
    >
      <Path d={path(filled, marks)} fill={colors.separator} />
      <Path d={path(0, filled)} fill={color} />
    </Svg>
  );
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
