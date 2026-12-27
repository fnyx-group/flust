import type { Rank } from '@/domain/ranks';
import { PETALS_BOX, petalsPath, type Petals } from '@/ui/petals';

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

function petalsOf(circle: Rank['circle'], tier: Rank['tier'], lines: number): Petals {
  const lobes = LOBES[circle];
  const twist = (FULL_TWIST / lobes) * (TWISTS[circle][tier] ?? 1);
  return { lobes, lines, inner: INNER, outer: OUTER, twist, turn: TURN };
}

// The path is kept once built: the same few emblems come back on every screen.
export function emblemDrawing({ circle, tier, unlocked, size }: EmblemOf): EmblemDrawing {
  const lines = unlocked ? lineCount(size) : LOCKED_LINES;
  const key = `${circle}-${tier}-${lines}`;
  const path = paths.get(key) ?? petalsPath(petalsOf(circle, tier, lines));
  paths.set(key, path);
  const width = unlocked ? lineWidth(size) : LOCKED_STROKE;
  return { path, strokeWidth: (width * PETALS_BOX) / size };
}

// An unlocked emblem that opens is drawn in several layers of lines, from the inside out. Together
// they are the emblem.
const LAYERS = 8;

export type EmblemLayer = {
  readonly path: string;
  // The share of the drawing that it needs, around the center.
  readonly share: number;
  // Folded, every layer lies on the first line, itself half its size: what each one has to grow from,
  // in shares of its size, and to turn back by, in radians.
  readonly folded: { readonly scale: number; readonly turn: number };
};

const FOLDED_SIZE = 0.5;

export function emblemLayers({ circle, tier, size }: Omit<EmblemOf, 'unlocked'>): {
  readonly layers: readonly EmblemLayer[];
  readonly strokeWidth: number;
} {
  const lines = lineCount(size);
  const petals = petalsOf(circle, tier, lines);
  const shareOf = (line: number) => line / (lines - 1);
  const layers = Array.from({ length: LAYERS }, (_, layer) => {
    const from = Math.ceil((layer * lines) / LAYERS);
    const to = Math.ceil(((layer + 1) * lines) / LAYERS);
    const outer = INNER + (OUTER - INNER) * shareOf(to - 1);
    // Whole points on each side, so that the lines of every layer fall on the same pixels.
    const around = Math.floor((size * (1 - outer / OUTER)) / 2);
    return {
      path: petalsPath(petals, from, to),
      share: 1 - (2 * around) / size,
      folded: {
        scale: (FOLDED_SIZE * INNER) / outer,
        turn: -petals.twist * shareOf((from + to - 1) / 2),
      },
    };
  });
  return { layers, strokeWidth: (lineWidth(size) * PETALS_BOX) / size };
}
