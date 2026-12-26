import Svg, { Path } from 'react-native-svg';

import { sizes } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

const VIEW_BOX = 16;

function circlePath(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
}

// The two ribbon tails, then the round seal above them, its ring cut out with the even-odd rule so
// the mark reads on any background.
const RIBBONS =
  'M4.6 8.5L2.8 15L5.2 13.9L6.6 15.8L8 10.2Z M11.4 8.5L13.2 15L10.8 13.9L9.4 15.8L8 10.2Z';
const SEAL = [circlePath(8, 6.4, 5.6), circlePath(8, 6.4, 4.05), circlePath(8, 6.4, 2.95)].join('');

// The mark of a yearly seal, after the Free soul rank name (docs/design/design-system.md).
// Decorative: the name next to it already says the year.
export function SealMark({ size = sizes.sealMark }: { size?: number }) {
  const { circleColors } = useTheme();
  const color = circleColors[5];
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${VIEW_BOX} ${VIEW_BOX}`}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="seal-mark"
    >
      <Path d={RIBBONS} fill={color} />
      <Path d={SEAL} fill={color} fillRule="evenodd" />
    </Svg>
  );
}
