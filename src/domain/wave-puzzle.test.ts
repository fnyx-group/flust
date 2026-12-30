import * as fc from 'fast-check';

import {
  isSolved,
  joinedTiles,
  newPuzzle,
  openSides,
  PUZZLE_SIZES,
  turnTile,
  type Puzzle,
  type Tile,
} from '@/domain/wave-puzzle';
import { randomFrom, solve, turnBy } from '@test/solve-puzzle';

const seeds = fc.integer({ min: 0, max: 2 ** 32 - 1 });
const sizes = fc.constantFrom(...PUZZLE_SIZES);
const puzzles = fc.tuple(sizes, seeds).map(([size, seed]) => newPuzzle(size, randomFrom(seed)));

describe('newPuzzle', () => {
  it('can always be solved, and is never solved already', async () => {
    await fc.assert(
      fc.property(puzzles, (puzzle) => {
        expect(isSolved(puzzle)).toBe(false);
        const turns = solve(puzzle);
        if (turns === null) throw new Error('No way through this puzzle.');
        expect(isSolved(turnBy(puzzle, turns))).toBe(true);
      }),
      { numRuns: 2_000 },
    );
  });

  it('goes in by the first column and out by the last one', async () => {
    await fc.assert(
      fc.property(puzzles, ({ columns, rows, tiles, entry, exit }) => {
        expect(tiles).toHaveLength(columns * rows);
        expect(entry % columns).toBe(0);
        expect(exit % columns).toBe(columns - 1);
      }),
    );
  });

  it('is rarely the same twice', () => {
    for (const size of PUZZLE_SIZES) {
      const drawn = Array.from({ length: 200 }, (_, seed) => {
        const { tiles, entry, exit } = newPuzzle(size, randomFrom(seed));
        return JSON.stringify([tiles.map(({ shape }) => shape), entry, exit]);
      });
      // The smallest ones have fewer ways through, turned in many ways.
      expect(new Set(drawn).size).toBeGreaterThan({ 3: 10, 4: 80, 5: 150 }[size.columns]);
    }
  });

  it.each([0, 0.3, 0.5, 0.999])('still makes one when the chance is stuck on %s', (stuck) => {
    for (const size of PUZZLE_SIZES) {
      const puzzle = newPuzzle(size, () => stuck);
      expect(isSolved(puzzle)).toBe(false);
      expect(solve(puzzle)).not.toBeNull();
    }
  });
});

describe('a tile', () => {
  it.each([
    ['straight', 0, ['top', 'bottom']],
    ['straight', 1, ['right', 'left']],
    ['bend', 0, ['top', 'right']],
    ['bend', 1, ['right', 'bottom']],
    ['bend', 2, ['bottom', 'left']],
    ['bend', 7, ['top', 'left']],
  ] as const)('%s, turned %i times, opens on its sides', (shape, turns, sides) => {
    expect(openSides({ shape, turns })).toEqual(sides);
  });

  it('is back after four turns, alone among the others', async () => {
    await fc.assert(
      fc.property(puzzles, fc.nat(), (puzzle, any) => {
        const index = any % puzzle.tiles.length;
        const once = turnTile(puzzle, index);
        once.tiles.forEach((tile, other) =>
          expect(tile.turns - (puzzle.tiles[other]?.turns ?? 0)).toBe(other === index ? 1 : 0),
        );
        const back = turnBy(puzzle, [...Array<number>(index).fill(0), 4]);
        expect(joinedTiles(back)).toEqual(joinedTiles(puzzle));
      }),
    );
  });
});

describe('the wave', () => {
  const line = (turns: number): Tile => ({ shape: 'straight', turns });
  const bend = (turns: number): Tile => ({ shape: 'bend', turns });
  const puzzle = (tiles: Tile[]): Puzzle => ({ columns: 2, rows: 2, tiles, entry: 0, exit: 1 });

  it('joins the tiles in its order, up to the first one that does not open on it', () => {
    // In at the top left, down, to the right, up, and out at the top right.
    const whole = puzzle([bend(2), bend(1), bend(0), bend(3)]);
    expect(joinedTiles(whole)).toEqual([0, 2, 3, 1]);
    expect(isSolved(whole)).toBe(true);
    expect(joinedTiles(turnTile(whole, 3))).toEqual([0, 2]);
    expect(joinedTiles(turnTile(whole, 0))).toEqual([0]);
    expect(joinedTiles(puzzle([line(0), bend(1), bend(0), bend(3)]))).toEqual([]);
  });

  it('is not whole when it comes out without going through every tile', () => {
    const short = puzzle([line(1), line(1), bend(0), bend(0)]);
    expect(joinedTiles(short)).toEqual([0, 1]);
    expect(isSolved(short)).toBe(false);
  });
});
