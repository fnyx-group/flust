import type { TextStyle } from 'react-native';

import type { CounterSize } from '@/domain/streak';

// A color laid at an opacity over what is under it: icon tiles, selected chips, danger cards. The
// opacities come from the theme (tints).
export function tint(color: string, alpha: number): string {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Each weight is a separate family because Android ignores fontWeight on custom fonts.
export const fonts = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semiBold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
  numberMedium: 'BarlowCondensed_500Medium',
  numberSemiBold: 'BarlowCondensed_600SemiBold',
} as const;

// Sizes and fonts only. The color comes from the theme, where the text is styled.
export const typography = {
  // The size comes from counterFontSizes.
  streakNumber: { fontFamily: fonts.numberSemiBold, fontVariant: ['tabular-nums'] },
  streakUnit: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32 },
  streakRest: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 14 },
  quote: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 26 },
  welcomeTitle: { fontFamily: fonts.extraBold, fontSize: 40, lineHeight: 46 },
  brandLockup: { fontFamily: fonts.extraBold, fontSize: 36 },
  screenTitle: { fontFamily: fonts.extraBold, fontSize: 28 },
  rankName: { fontFamily: fonts.extraBold, fontSize: 22 },
  unlockRankName: { fontFamily: fonts.extraBold, fontSize: 40, lineHeight: 46 },
  unlockLabel: { fontFamily: fonts.bold, fontSize: 14 },
  countdown: { fontFamily: fonts.numberSemiBold, fontSize: 22, fontVariant: ['tabular-nums'] },
  breathingCount: {
    fontFamily: fonts.numberSemiBold,
    fontSize: 56,
    lineHeight: 60,
    fontVariant: ['tabular-nums'],
  },
  summaryNumber: {
    fontFamily: fonts.numberSemiBold,
    fontSize: 48,
    lineHeight: 52,
    fontVariant: ['tabular-nums'],
  },
  breathingPhase: { fontFamily: fonts.semiBold, fontSize: 20 },
  stepperValue: { fontFamily: fonts.numberSemiBold, fontSize: 32, fontVariant: ['tabular-nums'] },
  calendarDay: { fontFamily: fonts.numberMedium, fontSize: 18, fontVariant: ['tabular-nums'] },
  wheelSelected: { fontFamily: fonts.numberSemiBold, fontSize: 30, fontVariant: ['tabular-nums'] },
  wheelRow: { fontFamily: fonts.numberMedium, fontSize: 22, fontVariant: ['tabular-nums'] },
  row: { fontFamily: fonts.semiBold, fontSize: 15 },
  badgeName: { fontFamily: fonts.extraBold, fontSize: 15 },
  rankCardName: { fontFamily: fonts.extraBold, fontSize: 18 },
  rankLineName: { fontFamily: fonts.extraBold, fontSize: 17 },
  quoteAuthor: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  helpNumber: {
    fontFamily: fonts.numberSemiBold,
    fontSize: 30,
    fontVariant: ['tabular-nums'],
  },
  body: { fontFamily: fonts.regular, fontSize: 15 },
  bodyLarge: { fontFamily: fonts.regular, fontSize: 16 },
  // Body text that can run over several lines.
  paragraph: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  paragraphSmall: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fonts.semiBold, fontSize: 13 },
  caption: { fontFamily: fonts.regular, fontSize: 12 },
  weekdayInitial: { fontFamily: fonts.semiBold, fontSize: 14 },
  primaryButton: { fontFamily: fonts.extraBold, fontSize: 17 },
  secondaryButton: { fontFamily: fonts.semiBold, fontSize: 15 },
  tabLabel: { fontFamily: fonts.semiBold, fontSize: 11 },
} as const satisfies Record<string, TextStyle>;

// The number inside the streak ring, by its digits: 2 or fewer (hours always), 3, then 4 or more.
// Each keeps the widest number of its group inside the ring (home/labels.test.ts measures it).
const counterFontSizes: Record<CounterSize, number> = {
  large: 150,
  medium: 130,
  small: 100,
};

// The boards are drawn for a screen 390 points wide.
const BOARD_WIDTH = 390;

// The largest the ring gets: the boards' size on a screen as wide as the boards or wider, smaller
// in proportion on a narrower one. The home screen may shrink it further to fit the height.
export function streakRingSize(windowWidth: number): number {
  return Math.round(sizes.streakRing * Math.min(1, windowWidth / BOARD_WIDTH));
}

// The number shrinks with the ring, so it fits the ring at every size.
export function counterFontSize(ring: number, counter: CounterSize): number {
  return Math.round((counterFontSizes[counter] * ring) / sizes.streakRing);
}

export const spacing = {
  screen: 20,
  screenTop: 60,
  card: 20,
  chipHorizontal: 18,
  chipVertical: 10,
  xxs: 2,
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 24,
  xxl: 32,
  // Inside a row of a card: select, radio, text entry and navigation rows.
  rowHorizontal: 20,
  rowVertical: 14,
} as const;

// Above this text scale, rows that put two texts side by side stack them, and grids lose a column.
export const largeTextScale = 1.3;

// The only texts that do not grow freely with the system text size, each capped because its
// place has a fixed size. Screen readers read each of them in full. See
// docs/decisions/0032-accessibility-pass.md.
export const maxFontScale = {
  // Inside the fixed size streak ring, and already the largest text on screen.
  streakCounter: 1,
  // On the 170 point disk inside the breathing ring. The phase name is a word or two and wraps
  // onto a second line on the disk; the 56 point seconds count may not grow.
  breathingPhase: 1.5,
  breathingCount: 1,
  // Two 48 point numbers side by side.
  lapseSummary: 1.2,
  // In the header row, next to the close button.
  countdown: 1.5,
  // Rows are 44 points high, the interval the wheel snaps to.
  wheel: 1.2,
  // The tab bar has a fixed height. iOS shows the label large on a long press.
  tabLabel: 1.3,
} as const;

export const pressedOpacity = 0.8;

// Clearly fainter than a pressed control, so a disabled button never looks available.
export const disabledOpacity = 0.4;

// The wheel rows next to the selected one: secondary text still at 4.5:1 on the background.
export const wheelNearOpacity = 0.7;

// The background color under a sheet, so the screen behind stays faintly visible.
export const backdropOpacity = 0.85;

export const radii = {
  card: 20,
  cardLarge: 22,
  primaryButton: 18,
  secondaryButton: 16,
  segmentedControl: 16,
  segment: 12,
  iconButton: 20,
  tabHighlight: 12,
  iconTile: 10,
  pill: 999,
} as const;

export const sizes = {
  primaryButtonHeight: 58,
  secondaryButtonHeight: 48,
  secondaryButtonHeightLarge: 50,
  iconButton: 40,
  switchWidth: 48,
  switchHeight: 28,
  // The minimum touch target on both platforms.
  touchTarget: 44,
  row: 60,
  // Chevrons and the back arrow.
  icon: 20,
  radio: 24,
  scaleOption: 52,
  emblem: 48,
  rankCardEmblem: 44,
  // The app icons of the discreet mode screen, as the home screen shows them.
  identityIcon: 44,
  rankLineEmblem: 24,
  currentRankEmblem: 64,
  gridEmblem: 36,
  unlockEmblem: 120,
  // The seal mark after a rank name, beside the 28 point name, and on the unlock emblem.
  sealMark: 16,
  sealMarkLarge: 24,
  sealMarkUnlock: 32,
  unlockRing: 196,
  currentRankOutline: 2,
  rankProgressHeight: 8,
  weekDay: 28,
  weekDayRing: 2,
  weekDayToday: 3,
  // A day of the statistics calendar, inside its 44 point cell.
  calendarDot: 36,
  // The bars of the statistics.
  countBarHeight: 8,
  // A tinted square behind a row's icon.
  iconTile: 36,
  callButton: 40,
  breathingRing: 220,
  breathingCircle: 170,
  breathingStroke: 3,
  streakRing: 280,
  streakRingStroke: 14,
} as const;
