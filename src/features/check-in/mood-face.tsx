import Svg, { Circle, Path } from 'react-native-svg';

import type { Mood } from '@/domain/check-in';
import { sizes } from '@/ui/theme';

// How far the mouth bends under its ends, or over them for a low mood.
const MOUTHS: Record<Mood, number> = { 1: -10, 2: -5, 3: 0, 4: 5, 5: 10 };

const STROKE_WIDTH = 1.8;
const BOLD_STROKE_WIDTH = 2.4;

type MoodFaceProps = { mood: Mood; color: string; bold: boolean };

// Five faces that differ by their mouth only, on the 36 unit grid of the mock-up. Always the same
// color, whatever the mood: no face is a warning.
export function MoodFace({ mood, color, bold }: MoodFaceProps) {
  return (
    <Svg
      width={sizes.moodFace}
      height={sizes.moodFace}
      viewBox="0 0 36 36"
      fill="none"
      stroke={color}
      strokeWidth={bold ? BOLD_STROKE_WIDTH : STROKE_WIDTH}
      strokeLinecap="round"
    >
      <Circle cx={18} cy={18} r={15} />
      <Path d={`M13 13v2M23 13v2M11 23q7 ${MOUTHS[mood]} 14 0`} />
    </Svg>
  );
}
