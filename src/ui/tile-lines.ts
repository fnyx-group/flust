// The lines of a tile of the puzzle, and of what stands beside them, in a square of 100 units. A tile
// has eight lines as far apart as those of the next one, so that two tiles that open on one another
// make a single wave.
const LINES = [-28, -20, -12, -4, 4, 12, 20, 28];

export const TILE_BOX = 100;

const MIDDLE = TILE_BOX / 2;

const drawn = (line: (offset: number, index: number) => string) => LINES.map(line).join('');

// Unturned, from the top to the bottom.
export const STRAIGHT_LINES = drawn((offset) => `M${MIDDLE + offset} 0V${TILE_BOX}`);

// Unturned, from the top to the right: arcs around the corner between the two.
export const BENT_LINES = drawn((offset) => {
  const radius = MIDDLE + offset;
  return `M${MIDDLE - offset} 0A${radius} ${radius} 0 0 0 ${TILE_BOX} ${radius}`;
});

// From one side to the other of a box of any width, for the lines that come from the edge of the
// screen.
export const sideLines = (width: number) =>
  drawn((offset) => `M0 ${MIDDLE + offset}H${Math.ceil(width)}`);

export const SWELL_LINES = drawn(
  (offset, index) =>
    `M2 ${round(62 + offset * 0.55)}C28 ${20 + index * 6} 40 ${22 + index * 6} 54 ${round(52 + offset * 0.4)}` +
    `S82 ${round(84 + offset * 0.3)} 98 ${round(46 + offset * 0.6)}`,
);

// Six circles around the same middle.
export const RING_LINES = [8, 15, 22, 29, 36, 43]
  .map(
    (radius) =>
      `M${MIDDLE - radius} ${MIDDLE}a${radius} ${radius} 0 1 0 ${2 * radius} 0` +
      `a${radius} ${radius} 0 1 0 ${-2 * radius} 0`,
  )
  .join('');

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
