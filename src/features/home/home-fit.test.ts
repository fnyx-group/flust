import {
  availableBeforeLapse,
  fitHome,
  HOME_WAVE_MIN,
  homeSpacing,
  homeWaveHeight,
  PINNED_MAX_SHARE,
  pinnedBlockHeight,
  pinsAllActions,
  type HomeHeights,
  type PinnedHeights,
} from '@/features/home/home-fit';
import { largeTextScale, sizes } from '@/ui/theme';
import { waveLines } from '@/ui/wave';

// Computed from the styles at font scale 1.0, with a two line quote without an author: the date and
// the line under the number take 44 points, and the rows 128 with their lines.
const HEIGHTS: HomeHeights = { counter: 44 + 121, quote: 48, rows: 128, notices: 0 };
// The same quote with its author's line: a 4 point gap and an 18 point line.
const WITH_AUTHOR: HomeHeights = { ...HEIGHTS, quote: 48 + 4 + 18 };

// The number follows the height of the window (counter-type.ts).
const onWindow = (height: number, heights = HEIGHTS): HomeHeights => ({
  ...heights,
  counter: 44 + Math.min(121, Math.floor(0.145 * height)),
});

// The height a phone takes outside the scrolling content: the top padding, the 44 point header row,
// the pinned buttons with their padding, and the tab bar with the system bar below it.
const PINNED =
  homeSpacing.actionsPadding + sizes.button + homeSpacing.actionsGap + sizes.textButton;
const ANDROID_CHROME = 60 + 44 + PINNED + 73;
// The iPhone SE: a 20 point status bar under the 60 point top padding, and a 49 point tab bar.
const IPHONE_SE_CHROME = 60 + 44 + PINNED + 49;

// Without the wave: the padding, the counter and its gap, the rows, and the quote with its gap.
const WITHOUT_QUOTE =
  2 * homeSpacing.middlePadding + HEIGHTS.counter + homeSpacing.middleGap + HEIGHTS.rows;
const WITH_QUOTE = WITHOUT_QUOTE + homeSpacing.middleGap + HEIGHTS.quote;

// The result and whether the content it lays out is taller than the space, so that it scrolls.
function fit(available: number, fontScale = 1, heights: HomeHeights = HEIGHTS) {
  const { wave, quote } = fitHome({
    available,
    fontScale,
    waveMax: sizes.wave,
    heights,
  });
  const content =
    2 * homeSpacing.middlePadding +
    heights.counter +
    homeSpacing.middleGap +
    wave +
    (quote ? homeSpacing.middleGap + heights.quote : 0) +
    heights.rows +
    heights.notices;
  return { wave, quote, scrolls: content > available };
}

describe('fitHome', () => {
  it('shows the full wave and the quote when they fit', () => {
    expect(fit(WITH_QUOTE + sizes.wave + 50)).toEqual({
      wave: sizes.wave,
      quote: true,
      scrolls: false,
    });
  });

  it('flattens the wave first, down to its lowest', () => {
    for (const wave of [100, HOME_WAVE_MIN]) {
      expect(fit(WITH_QUOTE + wave)).toEqual({ wave, quote: true, scrolls: false });
    }
  });

  it('then hides the quote, and the wave takes the height it frees', () => {
    expect(fit(WITH_QUOTE + HOME_WAVE_MIN - 1)).toEqual({
      wave: HOME_WAVE_MIN - 1 + homeSpacing.middleGap + HEIGHTS.quote,
      quote: false,
      scrolls: false,
    });
  });

  it('scrolls only when even the lowest wave does not fit', () => {
    expect(fit(WITHOUT_QUOTE + HOME_WAVE_MIN - 1)).toEqual({
      wave: HOME_WAVE_MIN,
      quote: false,
      scrolls: true,
    });
  });

  it('keeps the quote with large text and scrolls instead', () => {
    const large = largeTextScale + 0.1;
    expect(fit(WITH_QUOTE + HOME_WAVE_MIN - 1, large)).toEqual({
      wave: HOME_WAVE_MIN,
      quote: true,
      scrolls: true,
    });
    expect(fit(WITH_QUOTE + 100, large)).toEqual({ wave: 100, quote: true, scrolls: false });
  });

  it('makes room for the low mood card', () => {
    expect(fit(WITH_QUOTE + sizes.wave, 1, { ...HEIGHTS, notices: 60 })).toEqual({
      wave: sizes.wave - 60,
      quote: true,
      scrolls: false,
    });
  });

  it('does not scroll on a 667 point tall phone, with or without an author', () => {
    for (const heights of [HEIGHTS, WITH_AUTHOR]) {
      for (const chrome of [IPHONE_SE_CHROME, ANDROID_CHROME]) {
        expect(fit(667 - chrome, 1, onWindow(667, heights))).toMatchObject({
          quote: false,
          scrolls: false,
        });
      }
    }
  });

  it('keeps the quote on a 731 point tall phone, and one with an author from 757', () => {
    const at = (height: number, heights: HomeHeights) =>
      fit(height - ANDROID_CHROME, 1, onWindow(height, heights));
    expect(at(731, HEIGHTS)).toMatchObject({ quote: true, scrolls: false });
    expect(at(731, WITH_AUTHOR)).toMatchObject({ quote: false, scrolls: false });
    expect(at(757, WITH_AUTHOR)).toMatchObject({ quote: true, scrolls: false });
  });

  it('never makes the wave higher than it is for the screen width', () => {
    expect(fitHome({ available: 2000, fontScale: 1, waveMax: 127, heights: HEIGHTS }).wave).toBe(
      127,
    );
  });
});

const PHONES = [
  [390, 844],
  [393, 852],
  [360, 780],
  [320, 711],
] as const;

describe.each(PHONES)('after a lapse, at %d by %d points', (width, height) => {
  const fitWith = (heights: HomeHeights, lapsed: boolean, fontScale = 1) => {
    const pinned = { urge: sizes.button, lapse: sizes.textButton, undo: lapsed ? 44 : 0 };
    const available = availableBeforeLapse(height - 60 - 44 - 73, pinned, height);
    const input = { fontScale, waveMax: homeWaveHeight(width), heights: onWindow(height, heights) };
    return fitHome({ ...input, available });
  };

  it.each([
    ['without an author', HEIGHTS],
    ['with an author', WITH_AUTHOR],
  ])('keeps the height and the lines of the wave, with a quote %s', (_, heights) => {
    for (const fontScale of [1, largeTextScale + 0.1]) {
      const before = fitWith(heights, false, fontScale);
      const after = fitWith(heights, true, fontScale);
      expect(after.wave).toBe(before.wave);
      expect(waveLines(6, after.wave)).toBe(waveLines(6, before.wave));
    }
  });
});

describe('availableBeforeLapse', () => {
  it('leaves out the undo line, wherever it shows', () => {
    expect(availableBeforeLapse(600, DEFAULT_AFTER_LAPSE, 844)).toBe(
      600 - pinnedBlockHeight(DEFAULT),
    );
    expect(availableBeforeLapse(600, LARGEST_AFTER_LAPSE, LARGEST_WINDOW)).toBe(
      600 - pinnedBlockHeight(LARGEST),
    );
  });

  it('counts only the urge button when the lapse link is not pinned either', () => {
    const small = pinnedBlockHeight(LARGEST) / PINNED_MAX_SHARE - 1;
    expect(availableBeforeLapse(600, LARGEST, small)).toBe(
      600 - homeSpacing.actionsPadding - LARGEST.urge,
    );
  });
});

describe('homeWaveHeight', () => {
  it('follows the width of the screen, up to a large phone', () => {
    expect([320, 390, 430].map(homeWaveHeight)).toEqual([127, sizes.wave, 171]);
    expect(homeWaveHeight(800)).toBe(homeWaveHeight(1200));
  });
});

// Pixels of a `maestro hierarchy` dump of home on the emulator, in points.
function points(pixels: number, dpi: number): number {
  return (pixels * 160) / dpi;
}

// Font scale 1.0 at 420 dpi: the urge button and the lapse link, then the undo line after a lapse,
// from the bounds of each.
const DEFAULT: PinnedHeights = {
  urge: points(1872 - 1720, 420),
  lapse: points(2019 - 1893, 420),
  undo: 0,
};
const DEFAULT_AFTER_LAPSE: PinnedHeights = { ...DEFAULT, undo: points(2156 - 2040, 420) };
// Font scale 2.0 at 540 dpi, the largest display size: the urge button grows from 58 to 69 points,
// and the undo line wraps onto two rows. The window is 2400 pixels tall.
const LARGEST: PinnedHeights = {
  urge: points(1855 - 1622, 540),
  lapse: points(2086 - 1882, 540),
  undo: 0,
};
const LARGEST_AFTER_LAPSE: PinnedHeights = { ...LARGEST, undo: points(2086 - 1795, 540) };
const LARGEST_WINDOW = points(2400, 540);

describe('pinnedBlockHeight', () => {
  it('adds the padding above the block and the gap between its parts', () => {
    expect(pinnedBlockHeight({ urge: 56, lapse: 48, undo: 0 })).toBe(
      homeSpacing.actionsPadding + 56 + homeSpacing.actionsGap + 48,
    );
  });

  it('adds the undo line with its gap only while it shows', () => {
    expect(pinnedBlockHeight(DEFAULT_AFTER_LAPSE) - pinnedBlockHeight(DEFAULT)).toBeCloseTo(
      DEFAULT_AFTER_LAPSE.undo + homeSpacing.actionsGap,
    );
  });
});

describe('pinsAllActions', () => {
  it('pins the whole block at the default size, even on a small phone', () => {
    expect(pinsAllActions(DEFAULT, 568)).toBe(true);
    expect(pinsAllActions(DEFAULT, 667)).toBe(true);
  });

  it('still pins it after a lapse on a 667 point tall phone', () => {
    expect(pinsAllActions(DEFAULT_AFTER_LAPSE, 667)).toBe(true);
  });

  it('pins only the urge button once the undo line takes the block past its share', () => {
    expect(pinsAllActions(LARGEST, LARGEST_WINDOW)).toBe(true);
    expect(pinsAllActions(LARGEST_AFTER_LAPSE, LARGEST_WINDOW)).toBe(false);
  });

  it('allows the block exactly its share of the window', () => {
    const block = pinnedBlockHeight(DEFAULT);
    expect(pinsAllActions(DEFAULT, block / PINNED_MAX_SHARE)).toBe(true);
    expect(pinsAllActions(DEFAULT, block / PINNED_MAX_SHARE - 1)).toBe(false);
  });
});
