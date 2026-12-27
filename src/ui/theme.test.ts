import { paleThemes, seal, themes, violet, type Theme } from '@/ui/palettes';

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

describe.each<[string, Theme]>(Object.entries(themes))('contrast of the %s theme', (_, theme) => {
  const { colors, circleColors } = theme;

  it('writes every color as #RRGGBB', () => {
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
    // The selected segment, and a field that has the focus, with its placeholder.
    ['text', 'panel'],
    ['textSecondary', 'panel'],
    // A selected chip, and the round button of a new note.
    ['background', 'text'],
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

// What the help and About screens and two steps of the onboarding draw on their pale ground.
describe.each<[string, Theme]>(Object.entries(paleThemes))(
  'contrast of the %s theme on the pale ground',
  (_, { colors }) => {
    it.each<[Color, Color]>([
      ['text', 'background'],
      ['text', 'surface'],
      ['text', 'accentSurface'],
      ['textSecondary', 'background'],
      ['accentText', 'background'],
      ['danger', 'background'],
      // The phone on the filled round button of a number.
      ['background', 'calm'],
      // A selected chip, the filled button, and the shield in the middle of the flower.
      ['background', 'text'],
      ['onButton', 'button'],
    ])('reads %s on %s at 4.5:1 or more', (foreground, background) => {
      expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(TEXT);
    });

    it.each<Color>(['wave', 'accentText', 'button', 'outline'])(
      'shows %s shapes at 3:1 or more',
      (shape) => {
        expect(contrast(colors[shape], colors.background)).toBeGreaterThanOrEqual(SHAPE);
      },
    );

    it('shows the check of a selected chip at 3:1 or more', () => {
      expect(contrast(colors.checkOnText, colors.text)).toBeGreaterThanOrEqual(SHAPE);
    });
  },
);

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

// The welcome screen, and the sheet of languages that opens on it.
describe('contrast of the welcome screen', () => {
  const { colors } = violet;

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
});
