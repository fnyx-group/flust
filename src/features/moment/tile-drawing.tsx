import Svg, { G, Path } from 'react-native-svg';

import { useTheme } from '@/ui/theme-context';
import { BENT_LINES, RING_LINES, TILE_BOX } from '@/ui/tile-lines';

const WIDTH = 3 * TILE_BOX;
const HEIGHT = 2 * TILE_BOX;

const LINE = 1.25;
// Wider as well, as in the puzzle.
const LIT_LINE = 1.75;

// Six tiles of the puzzle. One wave goes through the first four, and the last two are still to turn.
const TILES = [
  { x: 0, y: 0, turn: 180, lit: true },
  { x: 0, y: 1, turn: 0, lit: true },
  { x: 1, y: 1, turn: 270, lit: true },
  { x: 1, y: 0, turn: 90, lit: true },
  { x: 2, y: 0, turn: 90, lit: false },
  { x: 2, y: 1, turn: 180, lit: false },
] as const;

// A ring, larger than the drawing is high.
const RING_SIZE = 1.68;

type TileDrawingProps = {
  exercise: 'puzzle' | 'senses';
  // On screen, in points.
  width: number;
  height: number;
};

// What an exercise looks like, on its tile. Still, and decoration: its name is under it.
export function TileDrawing({ exercise, width, height }: TileDrawingProps) {
  const { colors } = useTheme();
  // The drawing fills the place, whatever its shape.
  const unit = Math.min(WIDTH / width, HEIGHT / height);
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMid slice"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {exercise === 'puzzle' ? (
        TILES.map(({ x, y, turn, lit }) => (
          <G
            key={`${x}-${y}`}
            transform={`translate(${x * TILE_BOX} ${y * TILE_BOX}) rotate(${turn} ${TILE_BOX / 2} ${TILE_BOX / 2})`}
          >
            <Path
              d={BENT_LINES}
              fill="none"
              stroke={lit ? colors.wave : colors.outline}
              strokeWidth={(lit ? LIT_LINE : LINE) * unit}
            />
          </G>
        ))
      ) : (
        <G
          transform={`translate(${(WIDTH - RING_SIZE * TILE_BOX) / 2} ${(HEIGHT - RING_SIZE * TILE_BOX) / 2}) scale(${RING_SIZE})`}
        >
          <Path
            d={RING_LINES}
            fill="none"
            stroke={colors.wave}
            strokeWidth={(LIT_LINE * unit) / RING_SIZE}
          />
        </G>
      )}
    </Svg>
  );
}
