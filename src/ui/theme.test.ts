import { seal, themes, violet, type Theme } from '@/ui/palettes';
import { pressedOpacity } from '@/ui/theme';

type Color = keyof Theme['colors'];
type Rgb = readonly [number, number, number];

function rgb(hex: string): Rgb {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  return [r, g, b];
}

// A color drawn at an opacity over a background, as the screen shows it.
function blend([fr, fg, fb]: Rgb, [br, bg, bb]: Rgb, alpha: number): Rgb {
  return [
    alpha * fr + (1 - alpha) * br,
    alpha * fg + (1 - alpha) * bg,
    alpha * fb + (1 - alpha) * bb,
  ];
}

// WCAG 2.2 relative luminance and contrast ratio.
function luminance([r, g, b]: Rgb): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (lr ?? 0) + 0.7152 * (lg ?? 0) + 0.0722 * (lb ?? 0);
}

function ratio(foreground: Rgb, background: Rgb): number {
  const [light = 0, dark = 0] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a,
  );
  return (light + 0.05) / (dark + 0.05);
}

function contrast(foreground: string, background: string, alpha = 1): number {
  return ratio(blend(rgb(foreground), rgb(background), alpha), rgb(background));
}

const TEXT = 4.5;
const SHAPE = 3;

// Fixed colors, so that a change of palette leaves the check of the formula alone.
it('checks the ratio against known values', () => {
  const background: Rgb = [17, 17, 22];
  expect(ratio([255, 255, 255], background)).toBeCloseTo(18.82, 2);
  expect(ratio([92, 91, 102], background)).toBeCloseTo(2.82, 2);
  expect(ratio(blend([185, 184, 194], background, 0.5), background)).toBeCloseTo(3.24, 2);
});

it('gives the two themes the same roles, one light and one dark', () => {
  expect(Object.keys(themes)).toEqual(['light', 'dark']);
  expect(themes.light.dark).toBe(false);
  expect(themes.dark.dark).toBe(true);
});

it('has a white ground and neutral grays in the light theme', () => {
  const { colors } = themes.light;
  const partsOf = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  expect(partsOf(colors.background)).toEqual([255, 255, 255]);
  for (const name of ['surface', 'separator', 'text', 'textSecondary', 'muted'] as const) {
    const parts = partsOf(colors[name]);
    expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(8);
  }
});

describe.each<[string, Theme]>(Object.entries(themes))('contrast of the %s theme', (_, theme) => {
  const { colors, circleColors } = theme;

  it('writes every color as #RRGGBB', () => {
    const { deep, mid, bright } = theme.veils;
    for (const group of [colors, circleColors, { deep, mid, bright }]) {
      for (const color of Object.values(group)) expect(color).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  // Over white as over black: blue first, red next, and far from grey.
  it('keeps the veils violet over the background, and in sight', () => {
    const { deep, mid, bright, opacity } = theme.veils;
    const ground = rgb(colors.background);
    for (const color of [deep, mid, bright]) {
      const [r, g, b] = blend(rgb(color), ground, opacity.middle);
      expect(b).toBeGreaterThan(r);
      expect(r).toBeGreaterThan(g);
      expect(b - g).toBeGreaterThan(55);
      expect(ratio([r, g, b], ground)).toBeGreaterThan(1.8);
    }
  });

  it.each<[Color, Color]>([
    ['text', 'background'],
    ['text', 'surface'],
    ['text', 'separator'],
    ['text', 'accentSurface'],
    ['textSecondary', 'background'],
    ['textSecondary', 'surface'],
    ['textSecondary', 'separator'],
    ['textSecondary', 'accentSurface'],
    ['muted', 'background'],
    ['muted', 'surface'],
    ['accentText', 'background'],
    ['accentText', 'surface'],
    ['accentText', 'accentSurface'],
    // Section labels and circle names, on the screen and in cards.
    ['calm', 'background'],
    ['calm', 'surface'],
    ['calm', 'accentSurface'],
    ['moment', 'background'],
    ['moment', 'surface'],
    ['moment', 'accentSurface'],
    ['danger', 'background'],
    ['danger', 'surface'],
    // The selected segment, and a field that has the focus, with its placeholder.
    ['text', 'panel'],
    ['textSecondary', 'panel'],
    // A selected chip, and the round button of a new note.
    ['background', 'text'],
    // The phone on the round button of a help number.
    ['background', 'calm'],
    // Filled controls: buttons, clean days and the selected mood.
    ['onButton', 'button'],
    ['onAccent', 'accent'],
    ['onDanger', 'danger'],
    // Cards that warn.
    ['onCautionSurface', 'cautionSurface'],
    ['onDangerSurface', 'dangerSurface'],
  ])('reads %s text on %s at 4.5:1 or more', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(TEXT);
  });

  it.each<[Color, Color]>([
    ['accent', 'background'],
    ['accent', 'surface'],
    ['accent', 'accentSurface'],
    ['accentText', 'background'],
    ['wave', 'background'],
    ['breath', 'background'],
    ['calm', 'background'],
    ['calm', 'surface'],
    ['calm', 'accentSurface'],
    ['moment', 'background'],
    ['moment', 'surface'],
    ['moment', 'accentSurface'],
    ['text', 'surface'],
    ['danger', 'background'],
    ['button', 'background'],
    ['button', 'surface'],
    // The bars of the statistics, on their track.
    ['accent', 'separator'],
    ['moment', 'separator'],
    // Control outlines: the ring of an unchecked radio button, the borders of a secondary button,
    // a chip, a field and the selected segment, which show that something can be chosen or pressed.
    ['outline', 'background'],
    ['outline', 'surface'],
    ['outline', 'accentSurface'],
    ['outline', 'panel'],
    // The outline of a field that has the focus, inside and outside.
    ['accentText', 'panel'],
    // The check of a selected chip, and the mark of a choice on its card.
    ['checkOnText', 'text'],
    ['text', 'accentSurface'],
    // A switch, off then on, and its knob.
    ['switchOff', 'background'],
    ['switchOff', 'surface'],
    ['switchKnob', 'switchOff'],
    ['switchKnob', 'accent'],
    // A locked emblem, in the rank grid, on the screen of a rank and, before the first rank, on the
    // card of the current one.
    ['locked', 'background'],
    ['locked', 'surface'],
    ['locked', 'accentSurface'],
  ])('shows %s shapes on %s at 3:1 or more', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(SHAPE);
  });

  it.each<Color>(['background', 'surface', 'accentSurface'])(
    'shows every circle color on %s, as a shape and as text',
    (background) => {
      for (const color of Object.values(circleColors)) {
        expect(contrast(color, colors[background])).toBeGreaterThanOrEqual(TEXT);
      }
    },
  );

  // A rank is never drawn in the warning red (decision 0034).
  it('keeps every circle color apart from the danger color', () => {
    for (const color of Object.values(circleColors)) expect(color).not.toBe(colors.danger);
  });
});

// The petals fade toward their edge, on purpose: the light of their heart is what is seen first, and
// the words say the breath.
it('shows the edge of the breathing flower fainter than its heart, and still apart', () => {
  const { breath, breathEdge, background } = themes.dark.colors;
  expect(contrast(breathEdge, background)).toBeGreaterThan(2.5);
  expect(contrast(breathEdge, background)).toBeLessThan(contrast(breath, background) / 2);
});

describe('contrast of the yearly seal', () => {
  const { colors, circleColors } = seal;

  it('keeps its texts readable on the violet', () => {
    expect(contrast(colors.text, colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.textSecondary, colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors.onButton, colors.button)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps its emblem and its button apart from the violet', () => {
    expect(contrast(circleColors[5], colors.background)).toBeGreaterThanOrEqual(3);
    expect(contrast(colors.button, colors.background)).toBeGreaterThanOrEqual(3);
  });
});

// The welcome screen, the sheet of languages that opens on it, and the lock screen.
describe('contrast of the violet screens', () => {
  const { colors, disabledOpacity } = violet;

  it.each<[Color, Color]>([
    ['text', 'background'],
    ['text', 'surface'],
    ['text', 'accentSurface'],
    ['textSecondary', 'background'],
    ['onButton', 'button'],
  ])('reads %s on %s at 4.5:1 or more', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(TEXT);
  });

  it.each<[Color, Color]>([
    ['button', 'background'],
    ['outline', 'background'],
    ['outline', 'surface'],
    ['outline', 'accentSurface'],
    // The mark of the chosen language: a disk on its card, then the check on the disk.
    ['text', 'accentSurface'],
    ['background', 'text'],
  ])('shows %s on %s at 3:1 or more', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(SHAPE);
  });

  // During a wait on the lock screen, where the label and the button fade together.
  it('keeps the buttons that are off readable, and fainter than pressed ones', () => {
    const [violetOf, black, label] = [colors.background, colors.button, colors.onButton].map(rgb);
    if (!violetOf || !black || !label) throw new Error('No color.');
    const faded = (color: Rgb) => blend(color, violetOf, disabledOpacity);
    expect(ratio(faded(label), faded(black))).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(colors.text, colors.background, disabledOpacity)).toBeGreaterThanOrEqual(SHAPE);
    expect(contrast(colors.text, colors.background, pressedOpacity)).toBeGreaterThanOrEqual(TEXT);
    expect(disabledOpacity).toBeLessThan(pressedOpacity);
  });

  // Decoration, under 3:1 on purpose, even where the four veils lie over one another: the texts around
  // the wave come first.
  it('shows the wave as a darker violet, fainter than any text', () => {
    const { deep, mid, bright, opacity } = violet.veils;
    const ground = rgb(colors.background);
    const text = contrast(colors.textSecondary, colors.background);
    for (const color of [deep, mid, bright].map(rgb)) {
      const one = blend(color, ground, opacity.middle);
      expect(ratio(one, ground)).toBeGreaterThan(1.1);
      const all = [1, 2, 3, 4].reduce((under) => blend(color, under, opacity.sides), ground);
      expect(ratio(all, ground)).toBeLessThan(3);
      expect(ratio(all, ground)).toBeLessThan(text);
    }
  });
});
