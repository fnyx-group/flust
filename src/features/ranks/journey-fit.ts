import { sizes, spacing } from '@/ui/theme';

// The smallest the emblem of the journey tab gets before the rows go under the fold.
export const CURRENT_RANK_EMBLEM_MIN = 96;

// The most of the window height that the emblem takes.
const HEIGHT_SHARE = 0.25;

// Measured with onLayout, in points: what the tab shows from its title to its rows, without the
// emblem.
export type JourneyHeights = {
  readonly header: number;
  readonly name: number;
  // The total, the bar and what is left.
  readonly progress: number;
  readonly week: number;
  readonly rows: number;
};

export type JourneyFitInput = {
  // The height that shows without scrolling.
  readonly available: number;
  readonly windowHeight: number;
  readonly heights: JourneyHeights;
};

// Spacing of the journey tab, which its components use too, so the sum below matches the layout.
export const journeySpacing = {
  blocks: spacing.xl,
  underEmblem: spacing.s,
  // Between the last row and the tab bar.
  underRows: spacing.s,
} as const;

export function currentRankEmblemMax(windowHeight: number): number {
  return Math.round(Math.min(sizes.currentRankEmblem, windowHeight * HEIGHT_SHARE));
}

// The size of the emblem, which gets smaller so that every row shows without scrolling: nothing says
// that a row is hidden under the tab bar. On a low screen or with large text, the tab scrolls.
export function fitCurrentRank({ available, windowHeight, heights }: JourneyFitInput): number {
  const { header, name, progress, week, rows } = heights;
  const { blocks, underEmblem, underRows } = journeySpacing;
  const gaps = 4 * blocks + underEmblem + underRows;
  const room = Math.floor(available - (header + name + progress + week + rows + gaps));
  return Math.min(currentRankEmblemMax(windowHeight), Math.max(CURRENT_RANK_EMBLEM_MIN, room));
}
