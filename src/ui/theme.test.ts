import { themes, type Theme } from '@/ui/palettes';
import { wheelNearOpacity } from '@/ui/theme';

type Color = keyof Theme['colors'];
type Rgb = readonly [number, number, number];

function rgb(hex: string): Rgb {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  return [r, g, b];
}

// A color drawn at an opacity over a background, as the screen shows it.
function blend(foreground: string, background: string, alpha: number): Rgb {
  const [fr, fg, fb] = rgb(foreground);
  const [br, bg, bb] = rgb(background);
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
  return ratio(blend(foreground, background, alpha), rgb(background));
}

// Text on a tint of a color laid over a background, such as a selected chip.
function contrastOnTint(foreground: string, tinted: string, background: string, alpha: number) {
  return ratio(rgb(foreground), blend(tinted, background, alpha));
}

const TEXT = 4.5;
const SHAPE = 3;

it('checks the ratio against known values', () => {
  const { text, locked, textSecondary, background } = themes.dark.colors;
  expect(contrast(text, background)).toBeCloseTo(18.82, 2);
  expect(contrast(locked, background)).toBeCloseTo(2.82, 2);
  expect(contrast(textSecondary, background, 0.5)).toBeCloseTo(3.24, 2);
});

describe.each<[string, Theme]>(Object.entries(themes))('contrast of the %s theme', (_, theme) => {
  const { colors, circleColors, circleTextColors, tints } = theme;

  it('writes every color as #RRGGBB, which tint() reads', () => {
    for (const group of [colors, circleColors, circleTextColors]) {
      for (const color of Object.values(group)) expect(color).toMatch(/^#[0-9A-F]{6}$/i);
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
    ['accent', 'background'],
    ['accentText', 'background'],
    ['accentText', 'surface'],
    ['accentText', 'accentSurface'],
    // Section labels and circle names, on the screen and in cards.
    ['teal', 'background'],
    ['teal', 'surface'],
    ['teal', 'accentSurface'],
    ['gold', 'background'],
    ['gold', 'surface'],
    ['gold', 'accentSurface'],
    ['orange', 'background'],
    ['orange', 'surface'],
    ['orange', 'accentSurface'],
    ['danger', 'background'],
    ['danger', 'surface'],
    // Filled controls: buttons, the selected segment and the selected mood, and the breathing disk.
    ['onAccent', 'accent'],
    ['onAccent', 'teal'],
    ['onAccent', 'gold'],
    ['onAccent', 'danger'],
  ])('reads %s text on %s at 4.5:1 or more', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(TEXT);
  });

  // The wheel sheet has the background color; its rows fade out away from the selected one.
  it('reads the wheel rows next to the selected one at 4.5:1 or more', () => {
    const { textSecondary, background } = colors;
    expect(contrast(textSecondary, background, wheelNearOpacity)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each<[Color, Color, Color]>([
    ['text', 'accent', 'background'],
    ['text', 'teal', 'background'],
    ['text', 'gold', 'background'],
    ['text', 'accent', 'surface'],
    ['text', 'teal', 'surface'],
    ['text', 'gold', 'surface'],
    ['text', 'danger', 'surface'],
  ])('reads %s text on a tint of %s over %s at 4.5:1 or more', (text, tinted, background) => {
    for (const alpha of [tints.tile, tints.chip, tints.card]) {
      const ratioOnTint = contrastOnTint(colors[text], colors[tinted], colors[background], alpha);
      expect(ratioOnTint).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it.each<[Color, Color]>([
    ['accent', 'background'],
    ['accent', 'surface'],
    ['accent', 'accentSurface'],
    // Emblems take the color of their circle, on the screen, in cards and in the rank grid.
    ['teal', 'background'],
    ['teal', 'surface'],
    ['teal', 'accentSurface'],
    ['gold', 'background'],
    ['gold', 'surface'],
    ['gold', 'accentSurface'],
    ['orange', 'background'],
    ['orange', 'surface'],
    ['orange', 'accentSurface'],
    ['text', 'surface'],
    ['danger', 'background'],
    // The bars of the statistics, on their track.
    ['gold', 'separator'],
    // Control outlines: the ring of an unchecked radio button, the border of a secondary button and
    // the off switch track, which show that something can be chosen or pressed.
    ['muted', 'background'],
    ['muted', 'surface'],
  ])('shows %s shapes on %s at 3:1 or more', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(SHAPE);
  });

  // A theme chooses the color of each circle, so they are checked besides the named colors above.
  it.each<Color>(['background', 'surface', 'accentSurface'])(
    'shows every circle color on %s, as a shape and as text',
    (background) => {
      for (const color of Object.values(circleColors)) {
        expect(contrast(color, colors[background])).toBeGreaterThanOrEqual(SHAPE);
      }
      for (const color of Object.values(circleTextColors)) {
        expect(contrast(color, colors[background])).toBeGreaterThanOrEqual(TEXT);
      }
    },
  );

  // A rank is never drawn in the warning red (decision 0034).
  it('keeps every circle color apart from the danger color', () => {
    for (const color of Object.values(circleColors)) expect(color).not.toBe(colors.danger);
  });
});
