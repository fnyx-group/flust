import { boardWidth, largeTextScale, sizes, spacing } from '@/ui/theme';

// The lowest the wave gets before the home screen hides the quote.
export const HOME_WAVE_MIN = 60;

// Measured with onLayout, in points. The quote is measured even while it is hidden.
export type HomeHeights = {
  // The date, the number and the line under it.
  readonly counter: number;
  // The quote block: its text, two lines at most, and the author's line when there is one.
  readonly quote: number;
  // The rank and the check-in.
  readonly rows: number;
  // The low mood card, 0 when it does not show.
  readonly notices: number;
};

export type HomeFitInput = {
  // From availableBeforeLapse.
  readonly available: number;
  readonly fontScale: number;
  // The wave for the screen width (homeWaveHeight).
  readonly waveMax: number;
  readonly heights: HomeHeights;
};

// When even the lowest wave does not fit, the content scrolls above the pinned buttons.
export type HomeFit = {
  readonly wave: number;
  readonly quote: boolean;
};

// Spacing of the home screen, which HomeScreen uses too, so the sum below matches the layout.
export const homeSpacing = {
  // The least space above and below the block of counter, wave and quote, which is centered in
  // whatever height is left above the rows.
  middlePadding: spacing.m,
  // Between the counter, the wave and the quote.
  middleGap: spacing.s,
  // Above the pinned block, and between its parts.
  actionsPadding: spacing.l,
  actionsGap: spacing.s,
} as const;

// The wave keeps the shape of the boards on a wider phone, and stops growing on a tablet.
export function homeWaveHeight(windowWidth: number): number {
  return Math.round(sizes.wave * Math.min(1.25, windowWidth / boardWidth));
}

// The wave gets lower, down to HOME_WAVE_MIN, then the quote is hidden. Above largeTextScale the
// quote stays, since losing text would hurt more than scrolling.
export function fitHome({ available, fontScale, waveMax, heights }: HomeFitInput): HomeFit {
  const steps = fontScale > largeTextScale ? [true] : [true, false];
  for (const quote of steps) {
    const room = Math.floor(available - heightWithoutWave(quote, heights));
    if (room >= HOME_WAVE_MIN) return { wave: Math.min(waveMax, room), quote };
  }
  return { wave: HOME_WAVE_MIN, quote: steps.at(-1) ?? true };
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
// sizes, only the urge button stays pinned, and the rest scrolls under the notices.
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
// content scrolls for the height of that line instead.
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

function heightWithoutWave(quote: boolean, heights: HomeHeights): number {
  return (
    2 * homeSpacing.middlePadding +
    heights.counter +
    homeSpacing.middleGap +
    (quote ? homeSpacing.middleGap + heights.quote : 0) +
    heights.rows +
    heights.notices
  );
}
