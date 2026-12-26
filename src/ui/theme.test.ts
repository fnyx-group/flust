import { themes, type Theme } from '@/ui/palettes';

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

// Text on a tint of a color laid over a background, such as a selected chip.
function contrastOnTint(foreground: string, tinted: string, background: string, alpha: number) {
  return ratio(rgb(foreground), blend(rgb(tinted), rgb(background), alpha));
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

describe.each<[string, Theme]>(Object.entries(themes))('contrast of the %s theme', (_, theme) => {
  const { colors, circleColors, tints, facets } = theme;

  it('writes every color as #RRGGBB, which tint() reads', () => {
    for (const group of [colors, circleColors]) {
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
    // The selected segment.
    ['text', 'panel'],
    // Filled controls: buttons, clean days and the selected mood, and the breathing disk.
    ['onButton', 'button'],
    ['onAccent', 'accent'],
    ['onCalm', 'calm'],
    ['onDanger', 'danger'],
    // Cards that warn.
    ['onCautionSurface', 'cautionSurface'],
    ['onDangerSurface', 'dangerSurface'],
  ])('reads %s text on %s at 4.5:1 or more', (foreground, background) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(TEXT);
  });

  it.each<[Color, Color, Color]>([
    ['text', 'accent', 'background'],
    ['text', 'accentText', 'background'],
    ['text', 'calm', 'background'],
    ['text', 'moment', 'background'],
    ['text', 'accent', 'surface'],
    ['text', 'accentText', 'surface'],
    ['text', 'calm', 'surface'],
    ['text', 'moment', 'surface'],
    ['text', 'danger', 'surface'],
  ])('reads %s text on a tint of %s over %s at 4.5:1 or more', (text, tinted, background) => {
    for (const alpha of [tints.tile, tints.chip]) {
      const ratioOnTint = contrastOnTint(colors[text], colors[tinted], colors[background], alpha);
      expect(ratioOnTint).toBeGreaterThanOrEqual(TEXT);
    }
  });

  // The icon of a row or of a card is drawn on a tint of its own color.
  it.each<[Color, Color]>([
    ['accent', 'background'],
    ['accent', 'surface'],
    ['accent', 'accentSurface'],
    ['accentText', 'surface'],
    ['accentText', 'accentSurface'],
    ['calm', 'background'],
    ['calm', 'surface'],
    ['calm', 'accentSurface'],
    ['moment', 'background'],
    ['moment', 'surface'],
    ['moment', 'accentSurface'],
    ['danger', 'surface'],
    ['textSecondary', 'surface'],
    ['onCautionSurface', 'cautionSurface'],
    ['onDangerSurface', 'dangerSurface'],
  ])('shows a %s icon on its own tile over %s at 3:1 or more', (color, background) => {
    const ratioOnTile = contrastOnTint(
      colors[color],
      colors[color],
      colors[background],
      tints.tile,
    );
    expect(ratioOnTile).toBeGreaterThanOrEqual(SHAPE);
  });

  it.each<[Color, Color]>([
    ['accent', 'background'],
    ['accent', 'surface'],
    ['accent', 'accentSurface'],
    ['accentText', 'background'],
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
    ['locked', 'lockedFill'],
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

  // The details are cut out of the emblem, on its lit and shaded facets alike.
  it('shows the details of an emblem in every circle color', () => {
    for (const color of Object.values(circleColors)) {
      const lit = contrastOnTint(colors.emblemDetail, colors.emblemLight, color, facets.light);
      const shaded = contrastOnTint(colors.emblemDetail, colors.emblemShade, color, facets.shade);
      for (const facet of [contrast(colors.emblemDetail, color), lit, shaded]) {
        expect(facet).toBeGreaterThanOrEqual(SHAPE);
      }
    }
  });

  // Around the breathing disk and an unlocked rank.
  it('shows the faint rings at 3:1 or more', () => {
    for (const color of [colors.calm, ...Object.values(circleColors)]) {
      expect(contrast(color, colors.background, tints.ring)).toBeGreaterThanOrEqual(SHAPE);
    }
  });

  // A rank is never drawn in the warning red (decision 0034).
  it('keeps every circle color apart from the danger color', () => {
    for (const color of Object.values(circleColors)) expect(color).not.toBe(colors.danger);
  });
});
