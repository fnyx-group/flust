import Svg, { Path } from 'react-native-svg';

import { TILE_BOX } from '@/ui/tile-lines';

type StillLinesProps = {
  path: string;
  color: string;
  // On screen, in points.
  height: number;
  width?: number;
  lineWidth?: number;
};

// Lines drawn once, in a box of 100 units high: a tile of the puzzle, a ring. Decoration: what holds
// them says what they are. A parent view moves the image (docs/decisions/0067-line-drawings.md).
export function StillLines({
  path,
  color,
  height,
  width = height,
  lineWidth = 1.25,
}: StillLinesProps) {
  const unit = TILE_BOX / height;
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${width * unit} ${TILE_BOX}`}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={path} fill="none" stroke={color} strokeWidth={lineWidth * unit} />
    </Svg>
  );
}
