import { boardWidth, sizes, spacing } from '@/ui/theme';

// The lowest the wave gets before the home screen scrolls.
export const HOME_WAVE_MIN = 40;

// Measured with onLayout, in points.
export type HomeHeights = {
  // The date, the number and the line under it.
  readonly counter: number;
  // The rank and the check-in.
  readonly rows: number;
  // The low mood card, 0 when it does not show.
  readonly notices: number;
  // The line with the undo of a lapse, 0 when it does not show.
  readonly lapseLine: number;
};

export type HomeFitInput = {
  // From heightOverActions.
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
  // Between the date and the number.
  underDate: 18,
  // Between the counter and the wave. The veils can reach the top and the bottom of the wave's height,
  // so this and the padding under it are what keeps them away from the texts and the rows.
  middleGap: spacing.m,
  // Above the pinned block, and between its parts.
  actionsPadding: spacing.l,
  actionsGap: spacing.s,
} as const;

// The wave keeps the shape of the boards on a wider phone, and stops growing on a tablet.
export function homeWaveHeight(windowWidth: number): number {
  return Math.round(sizes.wave * Math.min(1.25, windowWidth / boardWidth));
}

// The height of the wave, which gets lower, down to HOME_WAVE_MIN, so that the rest fits, the line that
// shows after a lapse included. When even that is not enough, the content scrolls above the pinned
// buttons. While the low mood card shows, the wave goes away instead: help and what the person can do
// come before a drawing.
export function fitHome({ available, waveMax, heights }: HomeFitInput): number {
  const room = Math.floor(available - heightWithoutWave(heights));
  if (heights.notices > 0 && room < HOME_WAVE_MIN) return 0;
  return Math.min(waveMax, Math.max(HOME_WAVE_MIN, room));
}

// The block pinned under the scrolling content: the urge button and the lapse link, with the padding
// above them and the gap between them.
export type PinnedHeights = {
  readonly urge: number;
  readonly lapse: number;
};

// The most of the window height the pinned block may take. Beyond it, at large text or display
// sizes, only the urge button stays pinned, and the rest scrolls under the rows.
export const PINNED_MAX_SHARE = 0.3;

export function pinnedBlockHeight({ urge, lapse }: PinnedHeights): number {
  return homeSpacing.actionsPadding + urge + homeSpacing.actionsGap + lapse;
}

export function pinsAllActions(heights: PinnedHeights, windowHeight: number): boolean {
  return pinnedBlockHeight(heights) <= windowHeight * PINNED_MAX_SHARE;
}

// The height between the header and the pinned buttons. `body` is the height under the header.
export function heightOverActions(
  body: number,
  pinned: PinnedHeights,
  windowHeight: number,
): number {
  return pinsAllActions(pinned, windowHeight)
    ? body - pinnedBlockHeight(pinned)
    : body - homeSpacing.actionsPadding - pinned.urge;
}

function heightWithoutWave(heights: HomeHeights): number {
  return (
    2 * homeSpacing.middlePadding +
    heights.counter +
    homeSpacing.middleGap +
    heights.lapseLine +
    heights.rows +
    heights.notices
  );
}
