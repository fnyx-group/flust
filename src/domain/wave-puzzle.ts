// A small puzzle of tiles that turn. One wave goes in on the left, through every tile once, and out on
// the right. It is made from the wave: a way through all the tiles is drawn at random, cut into
// tiles, and the tiles are turned. So there is always a way to join them, whatever the chance.

// Clockwise from the top. A side is known by its place in the list, so that a quarter turn adds one.
export const SIDES = ['top', 'right', 'bottom', 'left'] as const;

export type Side = (typeof SIDES)[number];

export type PuzzleSize = { readonly columns: number; readonly rows: number };

// From the first puzzle to the third one and all those after it.
export const PUZZLE_SIZES = [
  { columns: 3, rows: 4 },
  { columns: 4, rows: 5 },
  { columns: 5, rows: 6 },
] as const satisfies readonly PuzzleSize[];

export type Tile = {
  readonly shape: 'straight' | 'bend';
  // Clockwise, a quarter each. It only grows, so that a drawing always turns the same way.
  readonly turns: number;
};

export type Puzzle = PuzzleSize & {
  // Row by row, from the top left.
  readonly tiles: readonly Tile[];
  // The tiles that the wave goes in and out by, in the first and in the last column.
  readonly entry: number;
  readonly exit: number;
};

// From 0 to 1, 1 excluded, like Math.random.
type Random = () => number;

type SideIndex = 0 | 1 | 2 | 3;

const TOP = 0;
const RIGHT = 1;
const BOTTOM = 2;
const LEFT = 3;

function turned(side: SideIndex, quarters: number): SideIndex {
  return ((side + quarters) % 4) as SideIndex;
}

const opposite = (side: SideIndex) => turned(side, 2);

// Unturned, a straight tile is open at the top and at the bottom, and a bend at the top and on the
// right.
function openings({ shape, turns }: Tile): readonly [SideIndex, SideIndex] {
  return [turned(TOP, turns), turned(shape === 'straight' ? BOTTOM : RIGHT, turns)];
}

// The two sides that the lines of a tile reach, clockwise from the top.
export function openSides(tile: Tile): readonly Side[] {
  const open = openings(tile);
  return SIDES.filter((_, side) => open.includes(side as SideIndex));
}

// The tile on that side, or null outside the puzzle.
function beside({ columns, rows }: PuzzleSize, tile: number, side: SideIndex): number | null {
  const column = tile % columns;
  if (side === TOP) return tile >= columns ? tile - columns : null;
  if (side === BOTTOM) return tile < columns * (rows - 1) ? tile + columns : null;
  if (side === RIGHT) return column < columns - 1 ? tile + 1 : null;
  return column > 0 ? tile - 1 : null;
}

// Down the first column, up the second one, and so on: through every tile, from the left to the right.
function plainWay({ columns, rows }: PuzzleSize): number[] {
  return Array.from({ length: columns * rows }, (_, step) => {
    const column = Math.floor(step / rows);
    const down = step % rows;
    return (column % 2 === 0 ? down : rows - 1 - down) * columns + column;
  });
}

// How many changes for each tile make a way that looks like none of the others.
const CHANGES_PER_TILE = 20;
// Enough to end on the right many times over. The last way that did is kept anyway.
const MOST_CHANGES = 20_000;

// A way through every tile, from the first column to the last one, at random. Each change takes one
// end of the way, joins it to a tile beside it and turns back the part in between, so the way always
// goes through every tile once.
function randomWay(size: PuzzleSize, random: Random): readonly number[] {
  let way = plainWay(size);
  const enough = way.length * CHANGES_PER_TILE;
  for (let change = 1; change <= MOST_CHANGES; change += 1) {
    if (random() < 0.5) way.reverse();
    const end = way.at(-1) ?? 0;
    const next = beside(size, end, Math.floor(random() * 4) as SideIndex);
    const at = next === null ? -1 : way.indexOf(next);
    if (at >= 0) way = [...way.slice(0, at + 1), ...way.slice(at + 1).reverse()];
    if (change < enough) continue;
    const across = leftToRight(size, way);
    if (across !== null) return across;
  }
  return plainWay(size);
}

function leftToRight({ columns }: PuzzleSize, way: readonly number[]): readonly number[] | null {
  const ends = [way.at(0) ?? 0, way.at(-1) ?? 0].map((tile) => tile % columns);
  if (ends[0] === 0 && ends[1] === columns - 1) return way;
  if (ends[1] === 0 && ends[0] === columns - 1) return [...way].reverse();
  return null;
}

// Most tiles are turned away from their place, and a few are already right.
const STRAIGHT_TURNED = 0.8;
const BEND_TURNED = 0.85;

// The tile that opens on both sides, then turned at random.
function shuffledTile(from: SideIndex, to: SideIndex, random: Random): Tile {
  if (opposite(from) === to) {
    return { shape: 'straight', turns: (from % 2) + (random() < STRAIGHT_TURNED ? 1 : 0) };
  }
  const right = turned(from, 1) === to ? from : to;
  const away = random() < BEND_TURNED ? 1 + Math.floor(random() * 3) : 0;
  return { shape: 'bend', turns: right + away };
}

export function newPuzzle(size: PuzzleSize, random: Random): Puzzle {
  const way = randomWay(size, random);
  const sideOf = (tile: number, other: number): SideIndex =>
    ([TOP, RIGHT, BOTTOM, LEFT] as const).find((side) => beside(size, tile, side) === other) ?? TOP;

  const tiles: Tile[] = [];
  way.forEach((tile, step) => {
    const before = way[step - 1];
    const after = way[step + 1];
    const from = before === undefined ? LEFT : sideOf(tile, before);
    const to = after === undefined ? RIGHT : sideOf(tile, after);
    tiles[tile] = shuffledTile(from, to, random);
  });
  const { columns, rows } = size;
  const puzzle = { columns, rows, tiles, entry: way.at(0) ?? 0, exit: way.at(-1) ?? 0 };
  // By a rare chance, no tile was turned away: one turn of the first one is enough.
  return isSolved(puzzle) ? turnTile(puzzle, puzzle.entry) : puzzle;
}

export function turnTile(puzzle: Puzzle, turnedTile: number): Puzzle {
  return {
    ...puzzle,
    tiles: puzzle.tiles.map((tile, index) =>
      index === turnedTile ? { ...tile, turns: tile.turns + 1 } : tile,
    ),
  };
}

type Followed = { readonly joined: readonly number[]; readonly comesOut: boolean };

// Follows the wave from where it goes in, for as long as each tile opens on the one before.
function follow(puzzle: Puzzle): Followed {
  const joined: number[] = [];
  let tile: number | null = puzzle.entry;
  let from: SideIndex = LEFT;
  while (tile !== null && !joined.includes(tile)) {
    const open: readonly SideIndex[] = openings(puzzle.tiles[tile] ?? NO_TILE);
    if (!open.includes(from)) break;
    joined.push(tile);
    const to: SideIndex = open.find((side) => side !== from) ?? from;
    if (tile === puzzle.exit && to === RIGHT) return { joined, comesOut: true };
    tile = beside(puzzle, tile, to);
    from = opposite(to);
  }
  return { joined, comesOut: false };
}

const NO_TILE: Tile = { shape: 'straight', turns: 0 };

// The tiles that the wave reaches, in its order.
export function joinedTiles(puzzle: Puzzle): readonly number[] {
  return follow(puzzle).joined;
}

// One wave through all of them, and not a shorter one that leaves some out.
export function isSolved(puzzle: Puzzle): boolean {
  const { joined, comesOut } = follow(puzzle);
  return comesOut && joined.length === puzzle.tiles.length;
}
