import Svg, { Path } from 'react-native-svg';

import { PETALS_BOX } from '@/ui/petals';

type PetalsDrawingProps = {
  path: string;
  // In the units of the drawing.
  strokeWidth: number;
  color: string;
  size: number;
};

const CORNER = -PETALS_BOX / 2;

// Decoration: the text beside it says what it stands for. The system draws the path once, into an
// image, and moves that image when a parent view is animated (docs/decisions/0067-line-drawings.md).
export function PetalsDrawing({ path, strokeWidth, color, size }: PetalsDrawingProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${CORNER} ${CORNER} ${PETALS_BOX} ${PETALS_BOX}`}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={path} fill="none" stroke={color} strokeWidth={strokeWidth} />
    </Svg>
  );
}
