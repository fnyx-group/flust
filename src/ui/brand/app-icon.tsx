import Svg, { Path, Rect } from 'react-native-svg';

import { markColors } from '@/ui/fixed-colors';

// The mark of flust, the black symbol on its violet rounded square, as on the home screen of the
// phone. It is assets/brand/flust_icone-app_arrondie.svg, in the coordinates of the symbol: the
// square is 125 units wide, around the middle of the symbol.
export function AppIcon({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="-12.5 -11.5 125 125">
      <Rect x={-12.5} y={-11.5} width={125} height={125} rx={31.25} fill={markColors.background} />
      <SymbolShapes />
    </Svg>
  );
}

// The symbol without its square, for a screen that already has the violet of the mark.
export function AppSymbol({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <SymbolShapes />
    </Svg>
  );
}

function SymbolShapes() {
  return (
    <>
      <Path d="M63 10H23A40 40 0 0 1 63 50Z" fill={markColors.symbol} />
      <Rect x={49} y={30} width={14} height={62} fill={markColors.symbol} />
      <Rect x={35} y={52} width={42} height={12} fill={markColors.symbol} />
    </>
  );
}
