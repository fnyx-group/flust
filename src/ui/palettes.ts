import type { Rank } from '@/domain/ranks';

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
  // Cards that hold the user's own plan, calm hints, and choices that are made.
  readonly accentSurface: HexColor;

  // The lines of the waves and of the loops.
  readonly wave: HexColor;
  // The breathing flower, which shows on the night theme only.
  readonly breath: HexColor;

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

export type Theme = {
  // Whether the background is dark, for the system bars and the navigation library.
  readonly dark: boolean;
  readonly colors: Colors;
  // The color of each circle of ranks, for shapes and for text.
  readonly circleColors: Readonly<Record<Rank['circle'], HexColor>>;
};

const light: Theme = {
  dark: false,
  colors: {
    background: '#FAF9F6',
    surface: '#EFEEEA',
    panel: '#FFFFFF',
    separator: '#DEDCDC',
    text: '#131216',
    textSecondary: '#626069',
    muted: '#6C6A73',
    outline: '#85828D',
    checkOnText: '#C1AEFF',
    button: '#101013',
    onButton: '#FFFFFF',
    accent: '#7452DF',
    onAccent: '#FFFFFF',
    accentText: '#6140C4',
    accentSurface: '#EAE5FE',
    wave: '#7451EF',
    breath: '#6A4DCC',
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
    breath: '#C3A8FF',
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
};

// The two themes on a pale violet ground, for the help and About screens, the hard moments and the
// filter step of the onboarding, a link that leads nowhere and a filter that an erase left.
const paleLight: Theme = {
  ...light,
  // The calm cards would melt into the ground with the violet of the light theme.
  colors: {
    ...light.colors,
    background: '#EDE8FF',
    surface: '#DFD7FF',
    accentSurface: '#DFD7FF',
    separator: '#D2CCE3',
  },
};

const paleDark: Theme = {
  ...dark,
  colors: { ...dark.colors, background: '#1E182E', surface: '#302843', separator: '#443D54' },
};

export const paleThemes = { light: paleLight, dark: paleDark };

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

// The welcome screen, on the same violet, with the roles of the sheet of languages that opens on it.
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
};
