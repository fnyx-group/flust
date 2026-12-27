import type { TextStyle } from 'react-native';

import type { CounterSize } from '@/domain/streak';
import { scaledType } from '@/ui/scaled-type';

// A color laid at an opacity over what is under it, such as the round mark of a help
// number. The opacity comes from the theme (markTint).
export function tint(color: string, alpha: number): string {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Each weight is a separate family because Android ignores fontWeight on custom fonts.
export const fonts = {
  regular: 'InterTight_400Regular',
  medium: 'InterTight_500Medium',
  semiBold: 'InterTight_600SemiBold',
  bold: 'InterTight_700Bold',
  // The italic part of a title, and the unit of the streak.
  accent: 'InstrumentSerif_400Regular_Italic',
  // Small uppercase markers, and the text of the error report.
  mono: 'IBMPlexMono_500Medium',
} as const;

// Letter spacing is drawn in shares of the text size, and React Native takes points.
function tracking(fontSize: number, share: number): number {
  return Math.round(fontSize * share * 100) / 100;
}

// Sizes and fonts only. The color comes from the theme, where the text is styled. The styles
// of the titles, the brand, the streak and the lapse summary are tightly spaced: scaledType makes
// them follow the system text size (src/ui/scaled-type.ts).
export const typography = {
  // The size and the letter spacing come from streakNumberType.
  streakNumber: { fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  streakUnit: {
    fontFamily: fonts.accent,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: tracking(40, -0.025),
  },
  streakRest: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  welcomeTitle: {
    fontFamily: fonts.medium,
    fontSize: 57,
    lineHeight: 68,
    letterSpacing: tracking(57, -0.04),
  },
  unlockRankName: {
    fontFamily: fonts.medium,
    fontSize: 50,
    lineHeight: 60,
    letterSpacing: tracking(50, -0.04),
  },
  // iOS sets a line without italic about 5 points closer to an italic one under it. This line
  // height is the least that keeps their letters apart (test/title-fit.test.ts), and the other
  // titles have the same share.
  screenTitle: {
    fontFamily: fonts.medium,
    fontSize: 42,
    lineHeight: 50,
    letterSpacing: tracking(42, -0.04),
  },
  // The title of an empty list.
  emptyTitle: {
    fontFamily: fonts.semiBold,
    fontSize: 34,
    lineHeight: 41,
    letterSpacing: tracking(34, -0.035),
  },
  // The title of a sheet, and the name of the current rank.
  heading: {
    fontFamily: fonts.semiBold,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: tracking(26, -0.035),
  },
  // The word flust beside the mark, then under it.
  brandLockup: {
    fontFamily: fonts.bold,
    fontSize: 33,
    lineHeight: 40,
    letterSpacing: tracking(33, -0.055),
  },
  brandStacked: {
    fontFamily: fonts.bold,
    fontSize: 58,
    lineHeight: 70,
    letterSpacing: tracking(58, -0.055),
  },
  summaryNumber: {
    fontFamily: fonts.medium,
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: tracking(36, -0.04),
  },
  breathingCount: {
    fontFamily: fonts.medium,
    fontSize: 52,
    lineHeight: 60,
    fontVariant: ['tabular-nums'],
  },
  breathingPhase: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 22 },
  timeChip: { fontFamily: fonts.medium, fontSize: 18, fontVariant: ['tabular-nums'] },
  stepperValue: { fontFamily: fonts.medium, fontSize: 28, fontVariant: ['tabular-nums'] },
  helpNumber: { fontFamily: fonts.medium, fontSize: 24, fontVariant: ['tabular-nums'] },
  calendarDay: { fontFamily: fonts.regular, fontSize: 15, fontVariant: ['tabular-nums'] },
  wheelSelected: { fontFamily: fonts.medium, fontSize: 28, fontVariant: ['tabular-nums'] },
  wheelRow: { fontFamily: fonts.regular, fontSize: 19, fontVariant: ['tabular-nums'] },
  // The sentence of a plan.
  quote: {
    fontFamily: fonts.semiBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: tracking(20, -0.028),
  },
  // The name of what a card or a line holds: a note, a rank.
  cardTitle: { fontFamily: fonts.semiBold, fontSize: 17, letterSpacing: tracking(17, -0.023) },
  badgeName: { fontFamily: fonts.semiBold, fontSize: 15, letterSpacing: tracking(15, -0.01) },
  sectionLabel: { fontFamily: fonts.semiBold, fontSize: 15, letterSpacing: tracking(15, -0.01) },
  row: { fontFamily: fonts.medium, fontSize: 16, letterSpacing: tracking(16, -0.01) },
  body: { fontFamily: fonts.regular, fontSize: 15, letterSpacing: tracking(15, -0.01) },
  bodyLarge: { fontFamily: fonts.regular, fontSize: 16, letterSpacing: tracking(16, -0.01) },
  // The day of a note in the journal.
  entryDay: { fontFamily: fonts.accent, fontSize: 38, lineHeight: 42 },
  // The text of a note, on its own screen.
  prose: {
    fontFamily: fonts.regular,
    fontSize: 19,
    lineHeight: 30,
    letterSpacing: tracking(19, -0.01),
  },
  // Body text that can run over several lines.
  paragraph: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: tracking(16, -0.01),
  },
  paragraphSmall: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: tracking(15, -0.01),
  },
  // Under the title of a row, and the value at its end.
  detail: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: tracking(14, -0.01),
  },
  // The text of a hint card, and of one that warns.
  hint: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: tracking(14, -0.012),
  },
  hintStrong: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: tracking(15, -0.012),
  },
  quoteAuthor: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.semiBold, fontSize: 13 },
  caption: { fontFamily: fonts.regular, fontSize: 13 },
  // Uppercase by style: the translations keep their own case, and Marker gives it to screen
  // readers.
  marker: {
    fontFamily: fonts.mono,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: tracking(12, 0.085),
    textTransform: 'uppercase',
  },
  button: { fontFamily: fonts.semiBold, fontSize: 17, letterSpacing: tracking(17, -0.015) },
  textButton: { fontFamily: fonts.medium, fontSize: 15, letterSpacing: tracking(15, -0.01) },
  chip: { fontFamily: fonts.medium, fontSize: 15, letterSpacing: tracking(15, -0.01) },
  segment: { fontFamily: fonts.medium, fontSize: 14, letterSpacing: tracking(14, -0.01) },
  // Tabular figures, so that the time left does not shift.
  tag: {
    fontFamily: fonts.medium,
    fontSize: 13,
    letterSpacing: tracking(13, -0.012),
    fontVariant: ['tabular-nums'],
  },
  tabLabel: { fontFamily: fonts.medium, fontSize: 11.5 },
} as const satisfies Record<string, TextStyle>;

// The italic part of a title is larger than the text around it, since its letters are smaller.
export const accentType = { fontFamily: fonts.accent, scale: 1.14, tracking: -0.025 } as const;

// What a title with an italic part keeps free around its lines, in shares of its own size: the
// italic leans past the ends of a line, and its tails and the accents of capitals go past a line
// height this tight. Android cuts nothing more once the text overflows, but iOS cuts at the edges
// of the text, padding included. iOS also sets the tight lines lower in the font: it is what asks
// for this much at the top. test/title-fit.test.ts measures the four sides on the bundled fonts.
export const accentRoom = { top: 0.12, bottom: 0.04, left: 0.13, right: 0.18 } as const;

// The number inside the streak ring, by its digits: 2 or fewer (hours always), 3, then 4 or more.
// Each keeps the widest number of its group inside the ring (home/labels.test.ts measures it).
const counterFontSizes: Record<CounterSize, number> = {
  large: 121,
  medium: 112,
  small: 86,
};

const STREAK_NUMBER_TRACKING = -0.048;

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

// The unit under the number shrinks with the ring too, and leaves its width to the number.
export function streakUnitType(ring: number) {
  return scaledType(typography.streakUnit, ring / sizes.streakRing);
}

export function streakNumberType(ring: number, counter: CounterSize) {
  const fontSize = counterFontSize(ring, counter);
  return {
    ...typography.streakNumber,
    fontSize,
    lineHeight: fontSize,
    letterSpacing: tracking(fontSize, STREAK_NUMBER_TRACKING),
  };
}

export const spacing = {
  screen: 20,
  screenTop: 60,
  card: 20,
  chipHorizontal: 15,
  chipVertical: 10,
  // Between chips.
  chipGap: 9,
  hint: 15,
  hintGap: 10,
  // The label of a field, over it.
  fieldLabel: 8,
  fieldHorizontal: 15,
  fieldVertical: 14,
  xxs: 2,
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 24,
  xxl: 32,
  // Over and under a note of the journal.
  entryVertical: 18,
  // Inside a choice of a list.
  choiceHorizontal: 16,
  // Between the icon of a row, its text and what ends it.
  rowGap: 13,
  rowVertical: 12,
} as const;

// How far the italic of the largest title leans out of its line: what a scroll leaves it on each
// side (src/ui/scroll-view.tsx).
export const titleBleed = spacing.m;

// Above this text scale, rows that put two texts side by side stack them, and grids lose a column.
export const largeTextScale = 1.3;

const TITLE_CAP = 4 / 3;

// The only texts that do not grow freely with the system text size, each capped because its
// place has a fixed size. Screen readers read each of them in full. See
// docs/decisions/0032-accessibility-pass.md.
export const maxFontScale = {
  // Inside the fixed size streak ring, and already the largest text on screen.
  streakCounter: 1,
  // Above the content, where most titles stay while it scrolls: 56 points for a screen title, twice
  // the size of the text of a button. A title also stops where its longest word fills the line.
  title: TITLE_CAP,
  // The title field of a note, on several lines above the text. At a text scale of 2.0 it is still
  // larger than that text, and the keyboard leaves room for a line or two on a small screen.
  noteTitle: 1,
  // Already as large as a screen title gets. On a small screen at a text scale of 2.0, a larger one
  // pushes the button that starts the app out of sight.
  welcomeTitle: 1,
  // The title of a sheet of options stays in place while they scroll. It stops at the largest size
  // of a screen title, so it is never larger than one at the same text size.
  heading: (typography.screenTitle.fontSize * TITLE_CAP) / typography.heading.fontSize,
  // The same largest size, for the title of an empty list, above its text, and for the day of a note,
  // which is a number beside the title of the note and must not be larger than one.
  emptyTitle: (typography.screenTitle.fontSize * TITLE_CAP) / typography.emptyTitle.fontSize,
  entryDay: (typography.screenTitle.fontSize * TITLE_CAP) / typography.entryDay.fontSize,
  // The same largest size, for the name of a new rank or seal, above its button.
  unlockRankName:
    (typography.screenTitle.fontSize * TITLE_CAP) / typography.unlockRankName.fontSize,
  // Beside or under the mark, which keeps its size.
  brand: 1.3,
  // On the disk at the center of the breathing flower, which grows a little with the phase name. The
  // 52 point seconds count may not grow.
  breathingPhase: 1.5,
  breathingCount: 1,
  // Two 36 point numbers side by side. "23 h 59" fills its card already.
  lapseSummary: 1.2,
  lapseSummaryLong: 1,
  // Seven cells share the width of a calendar, 45 points each on a 360 point screen, and the ring of
  // today leaves the date 35 of them.
  calendarDay: 1.8,
  // Rows are 44 points high, the interval the wheel snaps to.
  wheel: 1.2,
  // The tab bar has a fixed height. iOS shows the label large on a long press.
  tabLabel: 1.3,
} as const;

export const pressedOpacity = 0.8;

// Clearly fainter than a pressed control, so a disabled button never looks available.
export const disabledOpacity = 0.4;

// The background color under a sheet, so the screen behind stays faintly visible.
export const backdropOpacity = 0.85;

export const radii = {
  card: 20,
  cardLarge: 22,
  button: 17,
  field: 14,
  // A choice of a list, and a mood.
  choice: 16,
  hint: 15,
  segmentedControl: 14,
  segment: 11,
  tabHighlight: 12,
  // The time of a reminder.
  timeChip: 12,
  pill: 999,
} as const;

export const sizes = {
  // Heights are minimums: every control grows with its text.
  button: 56,
  textButton: 48,
  // The mark at the end of a button, from its edge.
  buttonIconInset: 19,
  iconButton: 42,
  field: 55,
  switchWidth: 46,
  switchHeight: 28,
  // The minimum touch target on both platforms.
  touchTarget: 44,
  row: 57,
  choice: 59,
  icon: 21,
  // The chevron at the end of a row.
  chevron: 18,
  hintIcon: 19,
  // In a tag, a chip, and the mark of a choice.
  iconSmall: 16,
  tabIcon: 22,
  radio: 23,
  // A mood of the check-in, and the face on it.
  moodTile: 58,
  moodFace: 35,
  // The date of a note in the journal, beside its text.
  entryDate: 44,
  entry: 96,
  rankCardEmblem: 44,
  // The app icons of the discreet mode screen, as the home screen shows them.
  identityIcon: 44,
  rankLineEmblem: 24,
  currentRankEmblem: 64,
  gridEmblem: 36,
  // The largest; a smaller screen gets a smaller one (src/features/ranks/unlock-reveal.tsx).
  unlockEmblem: 302,
  // The seal mark after a rank name, beside the 28 point name, and on the unlock emblem.
  sealMark: 16,
  sealMarkLarge: 24,
  sealMarkUnlock: 32,
  currentRankOutline: 2,
  rankProgressHeight: 8,
  weekDay: 28,
  weekDayRing: 2,
  weekDayToday: 3,
  // A day of the statistics calendar, inside its 44 point cell.
  calendarDot: 36,
  // The bars of the statistics.
  countBarHeight: 8,
  callButton: 40,
  streakRing: 280,
  streakRingStroke: 14,
} as const;
