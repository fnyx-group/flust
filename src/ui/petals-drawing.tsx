import Svg, { Path } from 'react-native-svg';

import { PETALS_BOX } from '@/ui/petals';

type PetalsDrawingProps = {
  path: string;
  // In the units of the drawing.
  strokeWidth: number;
  color: string;
  size: number;
  // The share of the drawing that shows, around its center: a smaller image for lines that do not go
  // further.
  share?: number;
};

// Decoration: the text beside it says what it stands for. The system draws the path once, into an
// image, and moves that image when a parent view is animated (docs/decisions/0067-line-drawings.md).
export function PetalsDrawing({ path, strokeWidth, color, size, share = 1 }: PetalsDrawingProps) {
  const box = PETALS_BOX * share;
  return (
    <Svg
      width={size * share}
      height={size * share}
      viewBox={`${-box / 2} ${-box / 2} ${box} ${box}`}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={path} fill="none" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}
