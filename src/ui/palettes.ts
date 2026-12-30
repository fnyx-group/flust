import type { Rank } from '@/domain/ranks';
import { disabledOpacity } from '@/ui/theme';

// theme.test.ts only reads #RRGGBB. The type refuses another notation, and the test the length.
type HexColor = `#${string}`;

// Named after what they are for, since the same role is light in one theme and dark in the other.
// A color that text or a mark sits on comes with the color of that text, under "on".
type Colors = {
  readonly background: HexColor;
  readonly surface: HexColor;
  // Raised above the surface: the selected segment of a control.
  readonly panel: HexColor;
  readonly separator: HexColor;

  readonly text: HexColor;
  readonly textSecondary: HexColor;
  // Text that must read as dimmed, such as locked rank names, placeholders and unavailable days.
  readonly muted: HexColor;
  // The outlines of controls: chips, fields, the selected segment, the ring of a choice.
  readonly outline: HexColor;

  // The check of a selected chip, which is filled with the text color.
  readonly checkOnText: HexColor;

  // The filled button of a screen.
  readonly button: HexColor;
  readonly onButton: HexColor;

  // The violet of shapes: progress, clean days, what is chosen, switches.
  readonly accent: HexColor;
  readonly onAccent: HexColor;
  // The violet of text and labels.
  readonly accentText: HexColor;
  // Choices that are made.
  readonly accentSurface: HexColor;

  // The lines of the exercises.
  readonly wave: HexColor;
  // The petals of the breathing flower, near its heart and at their edge. They show on the night theme
  // only.
  readonly breath: HexColor;
  readonly breathEdge: HexColor;

  // Calm and protection: privacy, plans, listening lines.
  readonly calm: HexColor;
  // Moments and reminders: risk moments, urges, the evening check-in.
  readonly moment: HexColor;

  // A card that warns, where nothing is erased.
  readonly cautionSurface: HexColor;
  readonly onCautionSurface: HexColor;
  // Destructive actions and emergency numbers only. Never on the lapse screens, the counter or
  // the ranks.
  readonly danger: HexColor;
  readonly onDanger: HexColor;
  readonly dangerSurface: HexColor;
  readonly onDangerSurface: HexColor;

  // The track of a switch that is off, and its knob, on or off.
  readonly switchOff: HexColor;
  readonly switchKnob: HexColor;

  // The lines of a locked emblem, too faint for text: see muted.
  readonly locked: HexColor;
};

// The veils of the waves. Each one goes through the three colors from one side of the screen to the
// other, and lets what is behind it show, the most in its middle.
export type Veils = {
  readonly deep: HexColor;
  readonly mid: HexColor;
  readonly bright: HexColor;
  readonly opacity: { readonly sides: number; readonly middle: number };
};

export type Theme = {
  // Whether the background is dark, for the system bars and the navigation library.
  readonly dark: boolean;
  readonly colors: Colors;
  // The color of each circle of ranks, for shapes and for text.
  readonly circleColors: Readonly<Record<Rank['circle'], HexColor>>;
  readonly veils: Veils;
  // Of a button that is off.
  readonly disabledOpacity: number;
};

const light: Theme = {
  dark: false,
  colors: {
    background: '#FFFFFF',
    surface: '#F3F3F4',
    panel: '#FFFFFF',
    separator: '#E2E2E5',
    text: '#111113',
    textSecondary: '#5E5E66',
    muted: '#6B6B73',
    outline: '#85828D',
    checkOnText: '#C1AEFF',
    button: '#101013',
    onButton: '#FFFFFF',
    accent: '#7452DF',
    onAccent: '#FFFFFF',
    accentText: '#6140C4',
    accentSurface: '#EFEBFF',
    wave: '#7451EF',
    breath: '#6A4DCC',
    breathEdge: '#38277E',
    calm: '#127459',
    moment: '#945900',
    cautionSurface: '#FDEBC9',
    onCautionSurface: '#533511',
    danger: '#A4322D',
    onDanger: '#FFFFFF',
    dangerSurface: '#FCE6DF',
    onDangerSurface: '#842825',
    switchOff: '#85828D',
    switchKnob: '#FFFFFF',
    locked: '#85828D',
  },
  circleColors: { 1: '#127459', 2: '#6140C4', 3: '#945900', 4: '#B34318', 5: '#201739' },
  veils: {
    deep: '#5F3FD6',
    mid: '#7F5CF2',
    bright: '#9E84FF',
    opacity: { sides: 0.8, middle: 0.72 },
  },
  disabledOpacity,
};

const dark: Theme = {
  dark: true,
  colors: {
    background: '#15141A',
    surface: '#24232C',
    panel: '#383740',
    separator: '#37363B',
    text: '#FBFAF7',
    textSecondary: '#BBB8C7',
    muted: '#93919C',
    outline: '#95929E',
    checkOnText: '#241A40',
    button: '#A38BFF',
    onButton: '#0E0A14',
    accent: '#A38BFF',
    onAccent: '#0E0A14',
    accentText: '#B9A6FF',
    accentSurface: '#362E4C',
    wave: '#B59BFF',
    breath: '#BEA6FF',
    breathEdge: '#604AB0',
    calm: '#90D7B6',
    moment: '#FFD479',
    cautionSurface: '#392E1E',
    onCautionSurface: '#FFE7BD',
    danger: '#FFACA6',
    onDanger: '#250A09',
    dangerSurface: '#422020',
    onDangerSurface: '#FFD2CD',
    switchOff: '#74727B',
    switchKnob: '#15141A',
    locked: '#7E7C85',
  },
  circleColors: { 1: '#90D7B6', 2: '#B29AFF', 3: '#FFD479', 4: '#FFAC86', 5: '#E7DAFF' },
  veils: {
    deep: '#5C46B0',
    mid: '#8B6EF0',
    bright: '#A38BFF',
    opacity: { sides: 0.8, middle: 0.72 },
  },
  disabledOpacity,
};

// Every theme of the app. theme.test.ts checks the contrast of each one. Components never import
// this file, which ESLint checks: they read the theme they are in (src/ui/theme-context.tsx).
export const themes = { light, dark } satisfies Record<string, Theme>;

export type ThemeName = keyof typeof themes;

// The screen of a yearly seal, violet in both themes. It keeps the roles of the light theme that it
// does not show.
export const seal: Theme = {
  ...light,
  colors: {
    ...light.colors,
    background: '#A38BFF',
    separator: '#8873D8',
    text: '#0C0914',
    textSecondary: '#302449',
  },
  circleColors: { ...light.circleColors, 5: '#36246B' },
};

// The welcome screen, with the roles of the sheet of languages that opens on it, and the lock screen,
// both on the same violet.
export const violet: Theme = {
  ...seal,
  colors: {
    ...seal.colors,
    surface: '#B9A6FF',
    panel: '#C8BAFF',
    muted: '#302449',
    outline: '#4A3A78',
    accent: '#201739',
    accentText: '#201739',
    accentSurface: '#C8BAFF',
  },
  // Darker than the ground, and faint: the lock screen stays quiet.
  veils: {
    deep: '#5B3FBC',
    mid: '#6A4DCC',
    bright: '#7D61DE',
    opacity: { sides: 0.34, middle: 0.26 },
  },
  // A text that fades into the violet is lost sooner than on white: this keeps it at 3:1.
  disabledOpacity: 0.55,
};
