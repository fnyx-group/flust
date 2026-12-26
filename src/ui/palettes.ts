import type { Rank } from '@/domain/ranks';

// tint() only reads #RRGGBB. The type refuses another notation, and theme.test.ts the length.
type HexColor = `#${string}`;

type Colors = {
  readonly background: HexColor;
  readonly surface: HexColor;
  readonly separator: HexColor;
  // The outline of a locked emblem. Too dark for text or a control's outline: see muted.
  readonly locked: HexColor;
  // Text that must read as dimmed, such as locked rank names, placeholders and unavailable days,
  // and the outlines of controls: secondary buttons, the off switch track, the radio ring. At
  // least 4.5:1 on the background and on the surface, unlike locked.
  readonly muted: HexColor;
  readonly textSecondary: HexColor;
  readonly text: HexColor;
  readonly accent: HexColor;
  // The accent is under 4.5:1 on the surface, so violet text and labels use this lighter shade.
  readonly accentText: HexColor;
  // Cards that hold the user's own progress or plan: the rank card, the plan, the lapse hint.
  readonly accentSurface: HexColor;
  // Fill of a locked emblem, a shade above the surface.
  readonly lockedFill: HexColor;
  // Calm and protection: privacy, breathing, plans, listening lines, and circle I.
  readonly teal: HexColor;
  // Moments and reminders: risk moments, the evening check-in, and circle III.
  readonly gold: HexColor;
  // Circle IV. Kept apart from danger, so a rank never reads as a warning.
  readonly orange: HexColor;
  // Destructive actions and emergency numbers only. Never on the lapse screens, the counter or
  // the ranks.
  readonly danger: HexColor;
  readonly onAccent: HexColor;
};

export type Theme = {
  // Whether the background is dark, for the status bar and the navigation library.
  readonly dark: boolean;
  readonly colors: Colors;
  // Shapes take the circle's color; text takes its readable shade.
  readonly circleColors: Readonly<Record<Rank['circle'], HexColor>>;
  readonly circleTextColors: Readonly<Record<Rank['circle'], HexColor>>;
  // The opacities given to tint().
  readonly tints: {
    readonly tile: number;
    readonly chip: number;
    readonly card: number;
    readonly border: number;
  };
};

const darkColors: Colors = {
  background: '#111116',
  surface: '#1A1A21',
  separator: '#2A2A33',
  locked: '#5C5B66',
  muted: '#8A8994',
  textSecondary: '#B9B8C2',
  text: '#FFFFFF',
  accent: '#7B6BFF',
  accentText: '#A99EFF',
  accentSurface: '#1F1C33',
  lockedFill: '#22222B',
  teal: '#4FD1C5',
  gold: '#F2B84B',
  orange: '#FF9F5A',
  danger: '#FF7A7A',
  onAccent: '#111116',
};

const darkCircleColors: Theme['circleColors'] = {
  1: darkColors.teal,
  2: darkColors.accent,
  3: darkColors.gold,
  4: darkColors.orange,
  5: darkColors.text,
};

const dark: Theme = {
  dark: true,
  colors: darkColors,
  circleColors: darkCircleColors,
  // The violet of circle II is the only one too dark for text.
  circleTextColors: { ...darkCircleColors, 2: darkColors.accentText },
  tints: { tile: 0.16, chip: 0.22, card: 0.12, border: 0.5 },
};

// Every theme of the app. theme.test.ts checks the contrast of each one. Components never import
// this file, which ESLint checks: they read the theme they are in (src/ui/theme-context.tsx).
export const themes = { dark } satisfies Record<string, Theme>;

export type ThemeName = keyof typeof themes;
