import Svg, { Path, Rect } from 'react-native-svg';

import { notebookColors } from '@/ui/fixed-colors';

// The discreet mode's icon as the home screen shows it: assets/discreet/notebook-icon.svg, on the
// same rounded square as AppIcon, with corners of a quarter of its width.
export function NotebookAppIcon({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      <Rect width={1024} height={1024} rx={256} fill={notebookColors.background} />
      <Path
        d="M362 262H666A36 36 0 0 1 702 298V726A36 36 0 0 1 666 762H362A36 36 0 0 1 326 726V298A36 36 0 0 1 362 262Z"
        fill={notebookColors.page}
      />
      <Path
        d="M362 262H400V762H362A36 36 0 0 1 326 726V298A36 36 0 0 1 362 262Z"
        fill={notebookColors.spine}
      />
      <Rect x={618} y={262} width={24} height={500} fill={notebookColors.background} />
      <Rect x={452} y={372} width={120} height={64} rx={12} fill={notebookColors.spine} />
    </Svg>
  );
}
