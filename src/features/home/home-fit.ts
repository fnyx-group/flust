import { boardWidth, sizes, spacing } from '@/ui/theme';

// The lowest the wave gets before the home screen scrolls.
export const HOME_WAVE_MIN = 60;

// Measured with onLayout, in points.
export type HomeHeights = {
  // The date, the number and the line under it.
  readonly counter: number;
  // The rank and the check-in.
  readonly rows: number;
  // The low mood card, 0 when it does not show.
  readonly notices: number;
};

export type HomeFitInput = {
  // From availableBeforeLapse.
  readonly available: number;
  // The wave for the screen width (homeWaveHeight).
  readonly waveMax: number;
  readonly heights: HomeHeights;
};

// Spacing of the home screen, which HomeScreen uses too, so the sum below matches the layout.
export const homeSpacing = {
  // The least space above and below the block of counter and wave, which is centered in whatever
  // height is left above the rows.
  middlePadding: spacing.m,
  // Between the counter, the wave and the line that shows after a lapse.
  middleGap: spacing.s,
  // Above the pinned block, and between its parts.
  actionsPadding: spacing.l,
  actionsGap: spacing.s,
} as const;

// The wave keeps the shape of the boards on a wider phone, and stops growing on a tablet.
export function homeWaveHeight(windowWidth: number): number {
  return Math.round(sizes.wave * Math.min(1.25, windowWidth / boardWidth));
}

// The height of the wave, which gets lower, down to HOME_WAVE_MIN, so that the rest fits. When even
// that does not, the content scrolls above the pinned buttons. While the low mood card shows, the
// wave goes away instead: help and what the person can do come before a drawing.
export function fitHome({ available, waveMax, heights }: HomeFitInput): number {
  const room = Math.floor(available - heightWithoutWave(heights));
  if (heights.notices > 0 && room < HOME_WAVE_MIN) return 0;
  return Math.min(waveMax, Math.max(HOME_WAVE_MIN, room));
}

// The block pinned under the scrolling content: the urge button, the lapse link and, after a lapse,
// the undo line, with the padding above them and the gaps between them.
export type PinnedHeights = {
  readonly urge: number;
  readonly lapse: number;
  // 0 while the undo line is hidden, which also takes away its gap.
  readonly undo: number;
};

// The most of the window height the pinned block may take. Beyond it, at large text or display
// sizes, only the urge button stays pinned, and the rest scrolls under the rows.
export const PINNED_MAX_SHARE = 0.3;

export function pinnedBlockHeight({ urge, lapse, undo }: PinnedHeights): number {
  const parts = undo > 0 ? [urge, lapse, undo] : [urge, lapse];
  const total = parts.reduce((sum, part) => sum + part, 0);
  return homeSpacing.actionsPadding + total + (parts.length - 1) * homeSpacing.actionsGap;
}

export function pinsAllActions(heights: PinnedHeights, windowHeight: number): boolean {
  return pinnedBlockHeight(heights) <= windowHeight * PINNED_MAX_SHARE;
}

// The height between the header and the pinned buttons, as if the undo line did not show: `body` is
// the height under the header. A wave that got lower after a lapse would look like a loss, so the
// content scrolls for the height of that line instead, and for the one of the support line.
export function availableBeforeLapse(
  body: number,
  pinned: PinnedHeights,
  windowHeight: number,
): number {
  const before = { ...pinned, undo: 0 };
  return pinsAllActions(before, windowHeight)
    ? body - pinnedBlockHeight(before)
    : body - homeSpacing.actionsPadding - before.urge;
}

function heightWithoutWave(heights: HomeHeights): number {
  return (
    2 * homeSpacing.middlePadding +
    heights.counter +
    homeSpacing.middleGap +
    heights.rows +
    heights.notices
  );
}
