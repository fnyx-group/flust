import { openSides, turnTile, type Puzzle, type Side } from '@/domain/wave-puzzle';

// The same numbers for the same seed, so that a failure can be played again.
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

const MOVES: Record<Side, readonly [column: number, row: number]> = {
  top: [0, -1],
  right: [1, 0],
  bottom: [0, 1],
  left: [-1, 0],
};
const FACING = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' } as const;

// Solves a puzzle from its shapes alone, by trying every way in: it knows nothing of how the puzzle
// was made. Gives the turns to add to each tile.
export function solve({ columns, rows, tiles, entry, exit }: Puzzle): number[] | null {
  const turns = new Map<number, number>();
  const visit = (column: number, row: number, from: Side): boolean => {
    const index = row * columns + column;
    const tile = tiles[index];
    if (column < 0 || row < 0 || column >= columns || row >= rows || tile === undefined)
      return false;
    if (turns.has(index)) return false;
    for (const added of [0, 1, 2, 3]) {
      const open = openSides({ ...tile, turns: tile.turns + added });
      const to = open.find((side) => side !== from);
      if (!open.includes(from) || to === undefined) continue;
      turns.set(index, added);
      if (index === exit && to === 'right' && turns.size === tiles.length) return true;
      const [right, down] = MOVES[to];
      if (visit(column + right, row + down, FACING[to])) return true;
      turns.delete(index);
    }
    return false;
  };
  if (!visit(0, Math.floor(entry / columns), 'left')) return null;
  return tiles.map((_, index) => turns.get(index) ?? 0);
}

export const turnBy = (puzzle: Puzzle, turns: readonly number[]) =>
  turns.reduce(
    (before, times, tile) =>
      Array.from({ length: times }).reduce<Puzzle>((now) => turnTile(now, tile), before),
    puzzle,
  );
