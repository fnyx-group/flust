import {
  fitHome,
  heightOverActions,
  HOME_WAVE_MIN,
  homeSpacing,
  homeWaveHeight,
  PINNED_MAX_SHARE,
  pinnedBlockHeight,
  pinsAllActions,
  type HomeHeights,
  type PinnedHeights,
} from '@/features/home/home-fit';
import { boardWidth, sizes, spacing } from '@/ui/theme';
import { WAVE_WIDTH, wavePath } from '@/ui/wave';
import { homeWave } from '@/ui/wave-motion';
import { along, linesOf } from '@test/drawn-wave';

// Computed from the styles at font scale 1.0: the date and the line under the number take 42 points,
// with the space under the date, and the rows 128 with their lines.
const TEXTS = 42 + homeSpacing.underDate;
const HEIGHTS: HomeHeights = { counter: TEXTS + 121, rows: 128, notices: 0, lapseLine: 0 };

// The number follows the height of the window (counter-type.ts).
const onWindow = (height: number): HomeHeights => ({
  ...HEIGHTS,
  counter: TEXTS + Math.min(121, Math.floor(0.145 * height)),
});

// Without the wave: the padding, the counter and its gap, and the rows.
const WITHOUT_WAVE =
  2 * homeSpacing.middlePadding + HEIGHTS.counter + homeSpacing.middleGap + HEIGHTS.rows;

// The wave, and whether the content it lays out is taller than the space, so that it scrolls.
function fit(available: number, heights: HomeHeights = HEIGHTS, width = boardWidth) {
  const wave = fitHome({ available, waveMax: homeWaveHeight(width), heights });
  const content =
    2 * homeSpacing.middlePadding +
    heights.counter +
    homeSpacing.middleGap +
    wave +
    heights.lapseLine +
    heights.rows +
    heights.notices;
  return { wave, scrolls: content > available };
}

describe('fitHome', () => {
  it('shows the full wave when it fits', () => {
    expect(fit(WITHOUT_WAVE + sizes.wave + 50)).toEqual({ wave: sizes.wave, scrolls: false });
  });

  it('flattens the wave, down to its lowest', () => {
    for (const wave of [100, HOME_WAVE_MIN]) {
      expect(fit(WITHOUT_WAVE + wave)).toEqual({ wave, scrolls: false });
    }
  });

  it('scrolls only when even the lowest wave does not fit', () => {
    expect(fit(WITHOUT_WAVE + HOME_WAVE_MIN - 1)).toEqual({ wave: HOME_WAVE_MIN, scrolls: true });
  });

  it('makes room for the low mood card', () => {
    expect(fit(WITHOUT_WAVE + sizes.wave, { ...HEIGHTS, notices: 60 })).toEqual({
      wave: sizes.wave - 60,
      scrolls: false,
    });
  });

  it('makes room for the line of a lapse', () => {
    expect(fit(WITHOUT_WAVE + 150, { ...HEIGHTS, lapseLine: 48 })).toEqual({
      wave: 150 - 48,
      scrolls: false,
    });
  });

  it('leaves the wave out rather than hide more of home under the card', () => {
    const heights = { ...HEIGHTS, notices: 180 };
    const least = WITHOUT_WAVE + heights.notices + HOME_WAVE_MIN;
    expect(fit(least, heights)).toEqual({ wave: HOME_WAVE_MIN, scrolls: false });
    expect(fit(least - 1, heights)).toEqual({ wave: 0, scrolls: false });
  });

  it('never makes the wave higher than it is for the screen width', () => {
    expect(fitHome({ available: 2000, waveMax: 127, heights: HEIGHTS })).toBe(127);
  });
});

// The height left over the pinned buttons at the default text size. The tab bar takes 49 points, then
// the bar of the system, `inset`, and Screen its padding at the bottom.
function overActions(windowHeight: number, inset: number): number {
  const body = windowHeight - spacing.screenTop - sizes.homeHeader - 49 - inset - spacing.screen;
  return heightOverActions(body, { urge: sizes.button, lapse: sizes.textButton }, windowHeight);
}

const LAPSE_LINE = sizes.touchTarget;

// The day of a lapse adds its line, on one row at these widths (lapse-line.test.tsx).
const fitOn = (width: number, windowHeight: number, inset: number, lapseLine: number) =>
  fit(overActions(windowHeight, inset), { ...onWindow(windowHeight), lapseLine }, width);

describe('home at the default text size', () => {
  // The first one is the phone where the check-in row was cut in half: 1080 by 2400 at 420 dpi.
  it.each([
    [411, 914, 24],
    [360, 780, 24],
    [360, 800, 48],
    [390, 844, 34],
    [393, 852, 34],
  ])('is whole at %d by %d, and on the day of a lapse', (width, height, inset) => {
    const usual = fitOn(width, height, inset, 0);
    const lapsed = fitOn(width, height, inset, LAPSE_LINE);
    expect(usual.scrolls).toBe(false);
    expect(lapsed.scrolls).toBe(false);
    expect(lapsed.wave).toBeGreaterThan(HOME_WAVE_MIN);
    expect(lapsed.wave).toBeLessThan(usual.wave);
    // Never by more than the line takes.
    expect(usual.wave - lapsed.wave).toBeLessThanOrEqual(LAPSE_LINE);
  });

  // The least heights where it is, with the gestures of Android then its three buttons. The second one
  // is the low screen of scripts/e2e-android.sh.
  it.each([
    [375, 690, 24],
    [375, 720, 48],
  ])('is whole at %d by %d on a usual day only', (width, height, inset) => {
    expect(fitOn(width, height, inset, 0).scrolls).toBe(false);
    expect(fitOn(width, height, inset, LAPSE_LINE).scrolls).toBe(true);
  });

  it('is whole on the iPhone SE, and scrolls there on the day of a lapse', () => {
    expect(fitOn(375, 667, 0, 0).scrolls).toBe(false);
    expect(fitOn(375, 667, 0, LAPSE_LINE)).toEqual({ wave: HOME_WAVE_MIN, scrolls: true });
  });

  it.each([
    [360, 740, 24],
    [411, 731, 24],
    [360, 760, 48],
  ])('scrolls at %d by %d on the day of a lapse', (width, height, inset) => {
    expect(fitOn(width, height, inset, 0).scrolls).toBe(false);
    expect(fitOn(width, height, inset, LAPSE_LINE)).toEqual({ wave: HOME_WAVE_MIN, scrolls: true });
  });

  it('scrolls under the lowest wave at 360 by 640', () => {
    for (const lapseLine of [0, LAPSE_LINE]) {
      expect(fitOn(360, 640, 24, lapseLine)).toEqual({ wave: HOME_WAVE_MIN, scrolls: true });
    }
  });
});

describe('heightOverActions', () => {
  it('leaves out the whole pinned block', () => {
    expect(heightOverActions(600, DEFAULT, 844)).toBe(600 - pinnedBlockHeight(DEFAULT));
  });

  it('counts only the urge button when the lapse link is not pinned either', () => {
    const small = pinnedBlockHeight(LARGEST) / PINNED_MAX_SHARE - 1;
    expect(heightOverActions(600, LARGEST, small)).toBe(
      600 - homeSpacing.actionsPadding - LARGEST.urge,
    );
  });
});

// The lines may take the whole height of the wave, so what is around it is kept away by the spacing.
describe.each([360, 411])('the lines of the wave on a screen %d points wide', (width) => {
  const point = width / WAVE_WIDTH;
  // Half of what is drawn on each side of a line (src/ui/wave-drawing.tsx), rounded up.
  const HALF_LINE = 0.5;
  const LEAST_GAP = 11;
  const moments = Array.from({ length: 1_500 }, (_, index) => index * 7.3);

  // The gaps left over and under everything that shows, with a finger that goes around the wave.
  function gapsAt(height: number, depth: number) {
    const drawn = height / point;
    let top = Infinity;
    let bottom = Infinity;
    moments.forEach((moved, index) => {
      const press = {
        x: (index * 47) % WAVE_WIDTH,
        y: (((index * 31) % 100) / 100 - 0.5) * drawn,
        depth,
      };
      const path = wavePath({ lines: 8, height: drawn }, homeWave(moved, drawn / 2), press);
      for (const { x, y } of linesOf(path).flatMap((line) => along(line, 8))) {
        if (x < 0 || x > WAVE_WIDTH) continue;
        top = Math.min(top, y);
        bottom = Math.min(bottom, drawn - y);
      }
    });
    return {
      top: homeSpacing.middleGap + top * point - HALF_LINE,
      bottom: homeSpacing.middlePadding + bottom * point - HALF_LINE,
    };
  }

  it.each([HOME_WAVE_MIN, 90, 150, homeWaveHeight(width)])(
    'stay away from the texts and the rows, %d points high',
    (height) => {
      for (const depth of [0, 0.5, 1]) {
        const { top, bottom } = gapsAt(height, depth);
        expect(top).toBeGreaterThan(LEAST_GAP);
        expect(bottom).toBeGreaterThan(LEAST_GAP);
      }
    },
  );
});

describe('homeWaveHeight', () => {
  it('follows the width of the screen, up to a large phone', () => {
    expect([320, 390, 430].map(homeWaveHeight)).toEqual([192, sizes.wave, 258]);
    expect(homeWaveHeight(800)).toBe(homeWaveHeight(1200));
  });
});

// Pixels of a `maestro hierarchy` dump of home on the emulator, in points.
function points(pixels: number, dpi: number): number {
  return (pixels * 160) / dpi;
}

// Font scale 1.0 at 420 dpi: the urge button and the lapse link, from the bounds of each.
const DEFAULT: PinnedHeights = {
  urge: points(1872 - 1720, 420),
  lapse: points(2019 - 1893, 420),
};
// Font scale 2.0 at 540 dpi, the largest display size: the urge button grows from 58 to 69 points. The
// window is 2400 pixels tall.
const LARGEST: PinnedHeights = {
  urge: points(1855 - 1622, 540),
  lapse: points(2086 - 1882, 540),
};
const LARGEST_WINDOW = points(2400, 540);

describe('pinnedBlockHeight', () => {
  it('adds the padding above the block and the gap between its parts', () => {
    expect(pinnedBlockHeight({ urge: 56, lapse: 48 })).toBe(
      homeSpacing.actionsPadding + 56 + homeSpacing.actionsGap + 48,
    );
  });
});

describe('pinsAllActions', () => {
  it('pins the whole block at the default size, even on a small phone', () => {
    expect(pinsAllActions(DEFAULT, 568)).toBe(true);
    expect(pinsAllActions(DEFAULT, 667)).toBe(true);
  });

  it('still pins it at the largest text and display size', () => {
    expect(pinsAllActions(LARGEST, LARGEST_WINDOW)).toBe(true);
  });

  it('allows the block exactly its share of the window', () => {
    const block = pinnedBlockHeight(DEFAULT);
    expect(pinsAllActions(DEFAULT, block / PINNED_MAX_SHARE)).toBe(true);
    expect(pinsAllActions(DEFAULT, block / PINNED_MAX_SHARE - 1)).toBe(false);
  });
});
