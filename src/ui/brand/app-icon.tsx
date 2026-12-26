import Svg, { Path, Rect } from 'react-native-svg';

// The mark's own colors, the same on every background, so they stay out of the theme.
const mark = { background: '#A38BFF', symbol: '#000000' } as const;

// The mark of flust, the black symbol on its violet rounded square, as on the home screen of the
// phone. It is assets/brand/flust_icone-app_arrondie.svg, in the coordinates of the symbol: the
// square is 125 units wide, around the middle of the symbol.
export function AppIcon({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="-12.5 -11.5 125 125">
      <Rect x={-12.5} y={-11.5} width={125} height={125} rx={31.25} fill={mark.background} />
      <Path d="M63 10H23A40 40 0 0 1 63 50Z" fill={mark.symbol} />
      <Rect x={49} y={30} width={14} height={62} fill={mark.symbol} />
      <Rect x={35} y={52} width={42} height={12} fill={mark.symbol} />
    </Svg>
  );
}
