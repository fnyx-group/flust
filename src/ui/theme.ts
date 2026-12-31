import type { TextStyle } from 'react-native';

// Each weight is a separate family because Android ignores fontWeight on custom fonts.
export const fonts = {
  regular: 'InterTight_400Regular',
  medium: 'InterTight_500Medium',
  semiBold: 'InterTight_600SemiBold',
  bold: 'InterTight_700Bold',
} as const;

// Letter spacing is drawn in shares of the text size, and React Native takes points.
function tracking(fontSize: number, share: number): number {
  return Math.round(fontSize * share * 100) / 100;
}

// Sizes and fonts only. The color comes from the theme, where the text is styled. The styles
// of the titles, the brand, the streak and the lapse summary are tightly spaced: scaledType makes
// them follow the system text size (src/ui/scaled-type.ts).
export const typography = {
  // Its size follows the screen, and its unit is beside it: see src/features/home/counter-type.ts.
  streakNumber: { fontFamily: fonts.semiBold, fontVariant: ['tabular-nums'] },
  streakRest: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  welcomeTitle: {
    fontFamily: fonts.bold,
    fontSize: 44,
    lineHeight: 54,
    letterSpacing: tracking(44, -0.03),
  },
  currentRankName: {
    fontFamily: fonts.bold,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: tracking(34, -0.025),
  },
  unlockRankName: {
    fontFamily: fonts.bold,
    fontSize: 44,
    lineHeight: 54,
    letterSpacing: tracking(44, -0.03),
  },
  screenTitle: {
    fontFamily: fonts.bold,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: tracking(34, -0.025),
  },
  // The title of an empty list.
  emptyTitle: {
    fontFamily: fonts.semiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: tracking(22, -0.015),
  },
  // The title of a sheet, and the name of the current rank.
  heading: {
    fontFamily: fonts.semiBold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: tracking(24, -0.02),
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
    fontFamily: fonts.bold,
    fontSize: 56,
    lineHeight: 64,
    letterSpacing: tracking(56, -0.03),
  },
  // The time left of a request about the filter.
  countdownNumber: {
    fontFamily: fonts.semiBold,
    fontSize: 72,
    lineHeight: 84,
    letterSpacing: tracking(72, -0.05),
    fontVariant: ['tabular-nums'],
  },
  // Close under the phase name, so that the two stay away from the petals around them.
  breathingCount: {
    fontFamily: fonts.medium,
    fontSize: 44,
    lineHeight: 46,
    fontVariant: ['tabular-nums'],
  },
  breathingPhase: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 22 },
  // How many things to notice, in an exercise of the urge screen.
  senseNumber: {
    fontFamily: fonts.semiBold,
    fontSize: 104,
    lineHeight: 120,
    letterSpacing: tracking(104, -0.05),
    fontVariant: ['tabular-nums'],
  },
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
    letterSpacing: tracking(20, -0.01),
  },
  // The name of what a card or a line holds: a note, a rank.
  cardTitle: { fontFamily: fonts.semiBold, fontSize: 17, letterSpacing: tracking(17, -0.023) },
  badgeName: { fontFamily: fonts.semiBold, fontSize: 15, letterSpacing: tracking(15, -0.01) },
  sectionLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    lineHeight: 18,
    letterSpacing: tracking(15, -0.01),
  },
  row: { fontFamily: fonts.medium, fontSize: 16, letterSpacing: tracking(16, -0.01) },
  body: { fontFamily: fonts.regular, fontSize: 15, letterSpacing: tracking(15, -0.01) },
  bodyLarge: { fontFamily: fonts.regular, fontSize: 16, letterSpacing: tracking(16, -0.01) },
  // The day of a note in the journal.
  entryDay: { fontFamily: fonts.semiBold, fontSize: 24, lineHeight: 30 },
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
  label: { fontFamily: fonts.semiBold, fontSize: 13 },
  caption: { fontFamily: fonts.regular, fontSize: 13 },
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

// The units of the time left, inside its text.
export const countdownUnit = { fontFamily: fonts.medium, fontSize: 24, letterSpacing: 0 } as const;

// The boards are drawn for a screen 390 points wide.
export const boardWidth = 390;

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
  // Between the row of the back button and what is under it. A title is then at the same height on
  // every screen that has one.
  underHeader: 2,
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

// Above this text scale, rows that put two texts side by side stack them, and grids lose a column.
export const largeTextScale = 1.3;

const TITLE_CAP = 1.6;

// The only texts that do not grow freely with the system text size, each capped because its
// place has a fixed size. Screen readers read each of them in full. See
// docs/decisions/0032-accessibility-pass.md.
export const maxFontScale = {
  // Above the content, where most titles stay while it scrolls: 54 points for a screen title. A
  // title also stops where its longest word fills the line.
  title: TITLE_CAP,
  // The title field of a note, on several lines above the text. It is never smaller than
  // that text, and at a text scale of 2.0 the keyboard leaves room for a line or two on a small
  // screen.
  noteTitle: 1,
  // The same largest size, as larger pushes the button that starts the app out of sight on a small
  // screen at a text scale of 2.0.
  welcomeTitle: (typography.screenTitle.fontSize * TITLE_CAP) / typography.welcomeTitle.fontSize,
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
  // The same again, for the current rank on the journey tab.
  currentRankName:
    (typography.screenTitle.fontSize * TITLE_CAP) / typography.currentRankName.fontSize,
  // Beside or under the mark, which keeps its size.
  brand: 1.3,
  // In the heart of the breathing flower, which grows a little with the phase name. The seconds, 44
  // points high, may not grow.
  breathingPhase: 1.5,
  breathingCount: 1,
  // The numbers of the exercises, already 72 and 104 points high.
  exerciseNumber: 1,
  // Already 72 points high, and three digits must fit beside the emblem on a small screen.
  lapseSummary: 1.1,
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
  // The buttons of two lines on the urge screen.
  quickAction: 52,
  // The mark at the end of a button, from its edge.
  buttonIconInset: 19,
  // The whole touch target of a button that is only an icon, and the disk of a new note in it.
  iconButton: 48,
  iconDisk: 42,
  field: 55,
  switchWidth: 46,
  switchHeight: 28,
  // The minimum touch target on Android, and more than the 44 of iOS.
  touchTarget: 48,
  // A day of a calendar: seven of them fit a 360 point screen.
  calendarCell: 44,
  // The name flust and the tag of the filter, over home.
  homeHeader: 44,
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
  // The rank that a lapse keeps, beside the days.
  lapseEmblem: 96,
  // The mark beside the title of the settings.
  settingsMark: 46,
  // The app icons of the discreet mode screen, as the home screen shows them: in a list, then on a
  // tile.
  identityIcon: 44,
  identityTileIcon: 72,
  rankLineEmblem: 24,
  // On the journey tab, at most. It leaves the rows their room (src/features/ranks/journey-fit.ts).
  currentRankEmblem: 200,
  collectionEmblem: 60,
  // The largest; a smaller screen gets a smaller one (src/features/ranks/unlock-reveal.tsx).
  unlockEmblem: 302,
  // The seal mark after a rank name.
  sealMark: 16,
  currentRankOutline: 2,
  // The two figures of the statistics.
  figure: 44,
  // The marks of the bar toward the next rank: one in five has the height of the bar.
  graduatedBar: 24,
  graduatedBarMark: 18,
  weekDay: 28,
  weekDayRing: 2,
  weekDayToday: 3,
  // A day of the statistics calendar, inside its 44 point cell.
  calendarDot: 36,
  // The bars of the statistics.
  countBarHeight: 8,
  // The minus and the plus of a time.
  stepButton: 48,
  // The phone or the message at the end of a help number.
  callButton: 52,
  // The wave of the home screen where it has all its room, on a screen as wide as the boards.
  wave: 234,
  // The line over the active tab.
  tabLineWidth: 30,
  tabLineHeight: 3,
} as const;
