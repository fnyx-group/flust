import type { Rank } from '@/domain/ranks';
import { PETALS_BOX, petalsPath } from '@/ui/petals';

// The number of lobes names the circle, and the twist the rank in its circle
// (docs/product/ranks.md).
const LOBES: Readonly<Record<Rank['circle'], number>> = { 1: 3, 2: 4, 3: 6, 4: 8, 5: 12 };

const THREE_RANKS = { 1: 0.34, 2: 0.69, 3: 1 };
const TWISTS: Readonly<Record<Rank['circle'], Readonly<Partial<Record<Rank['tier'], number>>>>> = {
  1: THREE_RANKS,
  2: THREE_RANKS,
  3: THREE_RANKS,
  4: { 1: 0.5, 2: 1 },
  5: { 1: 0.82 },
};

// The largest twist, in radians, for a drawing of one lobe. More lobes turn less.
const FULL_TWIST = 4.01;

const TURN = 0.34;
const INNER = 0.42;
const OUTER = 0.96;

const FEWEST_LINES = 6;
const MOST_LINES = 48;

// A locked emblem is its first and last curves only, an outline still to be filled in. The two
// states then differ by their shape, not by their color alone.
const LOCKED_LINES = 2;
const LOCKED_STROKE = 1;

// Lines closer than about a point melt into a flat shape: a small emblem has fewer of them.
function lineCount(size: number): number {
  return Math.min(MOST_LINES, Math.max(FEWEST_LINES, Math.round(size * 0.3) - 2));
}

// In points: a little thicker on a large emblem.
function lineWidth(size: number): number {
  return 0.58 + size * 0.0014;
}

export type EmblemDrawing = { readonly path: string; readonly strokeWidth: number };

export type EmblemOf = {
  readonly circle: Rank['circle'];
  readonly tier: Rank['tier'];
  readonly unlocked: boolean;
  // Its side on screen, in points.
  readonly size: number;
};

const paths = new Map<string, string>();

// The path is kept once built: the same few emblems come back on every screen.
export function emblemDrawing({ circle, tier, unlocked, size }: EmblemOf): EmblemDrawing {
  const lines = unlocked ? lineCount(size) : LOCKED_LINES;
  const key = `${circle}-${tier}-${lines}`;
  const lobes = LOBES[circle];
  const path =
    paths.get(key) ??
    petalsPath({
      lobes,
      lines,
      inner: INNER,
      outer: OUTER,
      twist: (FULL_TWIST / lobes) * (TWISTS[circle][tier] ?? 1),
      turn: TURN,
    });
  paths.set(key, path);
  const width = unlocked ? lineWidth(size) : LOCKED_STROKE;
  return { path, strokeWidth: (width * PETALS_BOX) / size };
}
