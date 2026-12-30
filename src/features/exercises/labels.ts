import type { TFunction } from 'i18next';

import type { Sense } from '@/domain/senses';
import { ratingChange } from '@/domain/urge-rating';
import { joinedTiles, openSides, type Puzzle } from '@/domain/wave-puzzle';

export const EXERCISES = ['puzzle', 'surf', 'senses'] as const;

export type Exercise = (typeof EXERCISES)[number];

export function exerciseName(t: TFunction, exercise: Exercise): string {
  return t(`emergency.exercises.${exercise}.name`);
}

// "Open at the top and on the right, joined", for screen readers.
export function tileState(t: TFunction, puzzle: Puzzle, index: number): string {
  const tile = puzzle.tiles[index];
  if (tile === undefined) return '';
  const [first, second] = openSides(tile).map((side) =>
    t(`emergency.exercises.puzzle.sides.${side}`),
  );
  const joined = joinedTiles(puzzle).includes(index);
  return t(`emergency.exercises.puzzle.${joined ? 'joined' : 'apart'}`, { first, second });
}

// Where the tile is comes first: it is what tells them apart.
export function tileLabel(t: TFunction, puzzle: Puzzle, index: number): string {
  return t('emergency.exercises.puzzle.tile', {
    row: rowOf(puzzle, index),
    column: (index % puzzle.columns) + 1,
    state: tileState(t, puzzle, index),
  });
}

// The rule, and where the lines at the sides of the puzzle are.
export function spokenRule(t: TFunction, puzzle: Puzzle): string {
  return `${t('emergency.exercises.puzzle.rule')} ${spokenEnds(t, puzzle)}`;
}

// The puzzle that has just taken the place of another one.
export function spokenPuzzle(t: TFunction, puzzle: Puzzle): string {
  const { columns, rows } = puzzle;
  return `${t('emergency.exercises.puzzle.next', { columns, rows })} ${spokenEnds(t, puzzle)}`;
}

function spokenEnds(t: TFunction, puzzle: Puzzle): string {
  return t('emergency.exercises.puzzle.ends', {
    entry: rowOf(puzzle, puzzle.entry),
    exit: rowOf(puzzle, puzzle.exit),
  });
}

function rowOf({ columns }: Puzzle, index: number): number {
  return Math.floor(index / columns) + 1;
}

export function surfSentences(t: TFunction): readonly string[] {
  return (['come', 'body', 'breathe', 'nothing', 'above'] as const).map((key) =>
    t(`emergency.exercises.surf.sentences.${key}`),
  );
}

type Result = { title: string; text: string };

// Only what the person said, and never that one number is better than another.
export function surfResult(t: TFunction, before: number, after: number): Result {
  const change = ratingChange(before, after);
  return {
    title:
      change === 'same'
        ? t('emergency.exercises.surf.still', { number: after })
        : t('emergency.exercises.surf.change', { before, after }),
    text: t(`emergency.exercises.surf.results.${change}`),
  };
}

export function senseThings(t: TFunction, { id }: Sense): string {
  return t(`emergency.exercises.senses.things.${id}`);
}

// "Touch a ring for each one": French agrees with the thing, and the last sense has a single ring.
export function senseRule(t: TFunction, { id }: Sense): string {
  return t(`emergency.exercises.senses.rules.${id}`);
}
