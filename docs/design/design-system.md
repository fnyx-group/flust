# Design system

This document defines the visual language of flust: colors, typography, layout, navigation and tone. The app has a light and a dark theme.

## Colors

Both themes have the same roles. The app is in the dark theme, unless the light one or the phone's is chosen in the settings ([0064](../decisions/0064-light-and-dark-themes.md)).

| Token           | Light     | Dark      | Use                                                                        |
| --------------- | --------- | --------- | -------------------------------------------------------------------------- |
| Background      | `#FFFFFF` | `#15141A` | Screen background                                                          |
| Surface         | `#F3F3F4` | `#24232C` | Cards                                                                      |
| Panel           | `#FFFFFF` | `#383740` | The chosen segment of a control, a field that has the focus                |
| Accent surface  | `#EFEBFF` | `#362E4C` | A choice that is made                                                      |
| Separator       | `#E2E2E5` | `#37363B` | Separators, progress tracks                                                |
| Text            | `#111113` | `#FBFAF7` | Primary text                                                               |
| Secondary text  | `#5E5E66` | `#BBB8C7` | Labels and secondary text                                                  |
| Muted           | `#6B6B73` | `#93919C` | Dimmed text                                                                |
| Outline         | `#85828D` | `#95929E` | Outlines of controls: chips, fields, the mark of a choice                  |
| Button          | `#101013` | `#A38BFF` | Primary buttons                                                            |
| On button       | `#FFFFFF` | `#0E0A14` | Text and icons on them                                                     |
| Accent          | `#7452DF` | `#A38BFF` | Violet shapes: progress, clean days, choices, switches                     |
| On accent       | `#FFFFFF` | `#0E0A14` | Text and icons on the accent                                               |
| Accent text     | `#6140C4` | `#B9A6FF` | Violet text: the streak in progress, the outline of a field with the focus |
| Wave            | `#7451EF` | `#B59BFF` | The lines of the exercises                                                 |
| Breath          | `#6A4DCC` | `#BEA6FF` | The petals of the breathing flower near its heart, on a dark screen only   |
| Breath edge     | `#38277E` | `#604AB0` | Their outer edge                                                           |
| Calm            | `#127459` | `#90D7B6` | The round button of a help number                                          |
| Moment          | `#945900` | `#FFD479` | The bars of the statistics                                                 |
| Caution surface | `#FDEBC9` | `#392E1E` | Cards that warn when nothing is erased, with `#533511` or `#FFE7BD`        |
| Danger          | `#A4322D` | `#FFACA6` | Destructive actions and emergency numbers only                             |
| On danger       | `#FFFFFF` | `#250A09` | Text on a destructive button                                               |
| Danger surface  | `#FCE6DF` | `#422020` | Cards that warn before erasing, with `#842825` or `#FFD2CD`                |
| Switch off      | `#85828D` | `#74727B` | Track of a switch that is off                                              |
| Switch knob     | `#FFFFFF` | `#15141A` | Knob of a switch                                                           |
| Locked          | `#85828D` | `#7E7C85` | Lines of locked emblems only                                               |

Each circle of ranks has its color, for its emblems and its text:

| Circle | Light     | Dark      |
| ------ | --------- | --------- |
| I      | `#127459` | `#90D7B6` |
| II     | `#6140C4` | `#B29AFF` |
| III    | `#945900` | `#FFD479` |
| IV     | `#B34318` | `#FFAC86` |
| V      | `#201739` | `#E7DAFF` |

Every text color reaches 4.5:1 on the backgrounds it is used on, tinted fills included, and the shapes that carry information 3:1: the accent, the circle colors, the outlines of controls, both states of a switch, the lines of the emblems, locked or not, the breathing flower near its heart and the ring of a day with a lapse in the calendar. The separator color stays under 3:1. It is for lines, for the tracks of bars and for the rings of the week strip, which only say that a day is not clean, as the missing check does. The petals of the breathing flower fade to 2.7:1 at their edge: the words in the heart say the breath, and the petals only go with them. `src/ui/theme.test.ts` checks each pair, in every theme. The mark's violet `#A38BFF` is under 3:1 on the light backgrounds, so the light theme uses darker violets for shapes and for text. The panel is close to the surface, so the chosen segment also has an outline.

### Color meanings

Color says what something is about, never only decorates it. [Decision 0034](../decisions/0034-visual-refresh.md) gives the reasons.

In this document, violet is the accent, green the calm color, gold the moment color, and red the danger color. Their shades differ between the two themes.

- Violet marks what is active, chosen or done, and the main button: rank progress, clean days, the active tab, a filter that protects. A primary button is black in the light theme and violet in the dark one. A label, a title or a card is never violet. Section labels are in secondary text over a group of rows, which are what one reads, and in the text color over a paragraph or a question.
- Green is for the round button of a help number.
- Gold is for moments: bars of the statistics.
- Each circle of ranks has its color: green for I, violet for II, gold for III, orange for IV and, for V, a violet close to the text color. The same shade serves shapes and text.
- Amber is for a warning when nothing is erased: the cards of the backup and of the export.
- Red, the danger color, is only for destructive actions (erasing everything, deleting a note, removing a reason or a plan, clearing the error report) and for the emergency numbers of the help screen. It is never used on the lapse screens, the counter, the week strip or the ranks: no circle color is red, and a test checks that each differs from the danger color. The way to the help numbers, such as "Besoin d'aide ?" in the settings, is in the text color, like the other rows.

The light theme has a plain white ground, and its greys are neutral. Every screen has the same ground, but for the welcome screen, the lock screen and a yearly seal, which are violet, and the urge screen, ["Prendre un moment"](#prendre-un-moment) and ["À lire"](#à-lire), always dark.

A colored card is a warning, and nothing else: what is not encrypted, what cannot be undone, the passphrase. A hint, a reminder or a reassuring sentence is a line of text. The plain surface color stays for what is a thing of its own: a calendar, bars, the look of a notification, the message about a low mood, a suggested reminder.

The welcome screen is on the violet of the mark in both themes, with text close to black, a black button and the dark icons of a light screen in the system bars. Its language sheet has the same colors. The [lock screen](#lock) and its cover are on the same violet. There, a disabled button keeps 55 percent of its color rather than 40, since a text that fades into the violet is lost sooner.

The cards that warn have their own surface and text colors, and no border. An icon is in the text color, without a tile.

No gradients, but for the petals of the breathing flower and the veils of the waves, which would be flat spots without a shade. No emojis.

### Colors in code

A theme (`src/ui/palettes.ts`) holds the colors above, and the color of each circle. There are two for the whole app, `light` and `dark`, then `seal` for the screen of a yearly seal and `violet` for the welcome screen and the lock screen. A component never imports a palette, which ESLint checks: it reads the theme it is in when it renders, through `src/ui/theme-context.tsx`.

- `makeStyles(({ colors }) => ({ ... }))` replaces `StyleSheet.create` for styles that use a color. It returns the `useStyles` hook of the component, and builds one style sheet per theme, once. Styles without a color stay in `StyleSheet.create`.
- `useTheme()` gives the colors passed as props, such as those of an icon.
- `ThemeProvider` sets the theme by its name. `AppTheme` (`src/features/appearance/app-theme.tsx`) has the one of the whole app, and gives the theme to the navigation library, the system bars and what the system draws inside flust; `FixedThemeScreen` (`src/features/appearance/fixed-theme-screen.tsx`) keeps a screen in its own theme: `dark` for the urge screen, "Prendre un moment" and what it opens, and "À lire", `seal` for a yearly seal, `violet` for the welcome screen. It also asks for the system bars of that theme while the screen is in view. `FixedTheme`, in the same file, does the same for the lock screen and its cover, which are not routes. The root error boundary has its own provider, with the same theme.

Sizes, spacing and typography are the same in every theme and stay in `src/ui/theme.ts`. A `typography` entry has no color: the style that uses it sets one. The brand mark and the notebook app icon of the discreet mode never change with the theme: their colors are in `src/ui/fixed-colors.ts`.

## Mark

The mark of flust is its symbol in black `#000000` on a violet `#A38BFF` square with rounded corners. The owner chose black on violet on 2026-12-26, for the redesign "Ondes". The shape of the symbol did not change.

- Black on this violet reaches 7.69:1. The square reaches 6.71:1 on the dark background, 5.69:1 on its surface and 4.66:1 on its accent surface. On the light ones it reaches 2.73:1, 2.46:1 and 2.34:1: the black symbol carries the shape there, and the name is beside the mark or under it, except in the settings, where the mark is decoration.
- These two colors belong to the mark alone and stay the same on every background. They are not theme tokens: `src/ui/fixed-colors.ts` holds them.
- The symbol takes 65.6 percent of the height of the square and is centered in it. The corners have a radius of a quarter of its width.
- The name "flust" next to the mark or under it is in Inter Tight 700, tightly spaced, in a single color, the text color ([0065](../decisions/0065-ondes-typography.md)). In the lockup files, it is made of outlines from the same font. `flust-lockup.svg` has it for a dark background, `flust-lockup-light.svg` for a light one, and `flust-lockup-violet.svg` for the violet of the mark: the square would not show there, so the symbol is alone, over the name, as on the lock screen.
- On Android, the launcher cuts the icon to its own shape: the background is the violet, the foreground the black symbol, inside the safe circle, and the monochrome layer the symbol alone.
- The small icon of the notifications stays a white silhouette, which Android tints.

The splash is on the violet of the mark on every phone, whatever its theme and the one chosen in flust, like the lock screen and the welcome screen ([0064](../decisions/0064-light-and-dark-themes.md#update-2026-12-30-a-violet-splash)). On Android, it shows the black symbol alone, at the size of the lock screen ([0026](../decisions/0026-android-splash-symbol.md#update-2026-12-30-the-symbol-on-violet)). On iOS, it shows the symbol with the name under it, at the sizes and in the colors of the lock screen.

The sources are the SVG files of `assets/brand`. `scripts/build-icons.sh` draws the images with ImageMagick. After a change to one of them, draw the images of the app icon and of the splash again, then the [README banner](../readme/README.md):

    scripts/build-icons.sh
    node scripts/build-banner.ts

## Typography

One typeface, bundled with the app: Inter Tight, weights 400 to 700 ([0065](../decisions/0065-ondes-typography.md)).

Weight, size and space carry the hierarchy, and nothing else does: no italic, no capitals, no second typeface.

- A screen has one bold title. What matters most under it is the only other text over 20 points.
- A label over a part is as large as the text, in weight 600. What explains or completes is in secondary text, in weight 400.
- A unit is smaller than its number and in secondary text, on the same line.
- Parts are 24 points apart, and what belongs together 12 at most. Space says what goes with what before any line or card does.

Counters use tabular numbers so digits do not shift as they change.

| Style                | Size      | Weight | Spacing | Notes                                                       |
| -------------------- | --------- | ------ | ------- | ----------------------------------------------------------- |
| Streak number        | up to 121 | 600    | -0.04   | Line height of its size: see below                          |
| Streak unit          | up to 34  | 500    | -0.02   | Beside the number, secondary text                           |
| Under the streak     | 16        | 400    |         | Line height 22, secondary text                              |
| Welcome title        | 44        | 700    | -0.03   | Line height 54                                              |
| Unlocked rank name   | 44        | 700    | -0.03   | Line height 54                                              |
| Current rank name    | 34        | 700    | -0.025  | Line height 42                                              |
| Screen title         | 34        | 700    | -0.025  | Line height 42, also the title of a note                    |
| Empty title          | 22        | 600    | -0.015  | Line height 28: the title of an empty list                  |
| Heading              | 24        | 600    | -0.02   | Line height 30: sheets                                      |
| Brand lockup         | 33        | 700    | -0.055  | Line height 40: home header, About                          |
| Brand, stacked       | 58        | 700    | -0.055  | Lock screen                                                 |
| Breathing count      | 44        | 500    |         | Line height 46                                              |
| Lapse summary number | 56        | 700    | -0.03   | Line height 64                                              |
| Filter countdown     | 72        | 600    | -0.05   | Line height 84, its units in 24/500, secondary text         |
| Stepper value        | 28        | 500    |         |                                                             |
| Help number          | 24        | 500    |         |                                                             |
| Wheel, selected row  | 28        | 500    |         |                                                             |
| Wheel, other rows    | 19        | 400    |         |                                                             |
| Reminder time        | 18        | 500    |         | On its chip                                                 |
| Breathing phase      | 17        | 400    |         | Line height 22                                              |
| Plan sentence        | 20        | 600    | -0.01   | Line height 26, also for "Respirer" in a flower             |
| Card title           | 17        | 600    | -0.023  | Notes                                                       |
| Rank badge name      | 15        | 600    | -0.01   | Total on the Journey tab, notification preview              |
| Row                  | 16        | 500    | -0.01   |                                                             |
| Button               | 17        | 600    | -0.015  | Filled and outlined buttons                                 |
| Text button          | 15        | 500    | -0.01   | 600 for the compact button                                  |
| Chip                 | 15        | 500    | -0.01   |                                                             |
| Segment              | 14        | 500    | -0.01   | 600 when chosen                                             |
| Detail               | 14        | 400    | -0.01   | Line height 20: subtitle and value of a row                 |
| Hint                 | 14        | 400    | -0.012  | Line height 20: the text of a warning                       |
| Warning              | 15        | 600    | -0.012  | Line height 21: what stands out in a warning                |
| Tag                  | 13        | 500    | -0.012  | The countdown, the filter on home, the language             |
| Day of a note        | 24        | 600    |         | Line height 30, in the list of the journal                  |
| Text of a note       | 19        | 400    | -0.01   | Line height 30, on the note screen                          |
| Body                 | 15-16     | 400    | -0.01   |                                                             |
| Section label        | 15        | 600    | -0.01   | Line height 18. Secondary text, or the color of its section |
| Calendar day         | 15        | 400    |         | 600 on a fill, in 44 by 44 cells                            |
| Label                | 13        | 600    |         | Secondary text color, also the weekday initials             |
| Caption              | 13        | 400    |         |                                                             |
| Tab label            | 11.5      | 500    |         |                                                             |

The spacing between letters is in shares of the size.

### Titles

Titles are in weight 700, in sentence case, in one style from the first word to the last. A title has no full stop at its end. A question keeps its mark. A test checks every title of each language.

The titles of screens, sheets and empty lists are drawn by `Title` (`src/ui/title.tsx`), `ScreenTitle` for a screen. The title field of a note has the screen title style.

In French, the first day of a month is written "1er", as in "Vendredi 1er janvier", but for a day alone, which is a number: in a calendar, or beside a note.

Labels are in sentence case too, such as "Ce qui s'est passé" or "Nouveau rang": no capitals, no letter spacing.

The streak counter is the hero of home: the number, and its unit beside it, smaller and in secondary text, on one line ("24 jours", "7 heures"). Under it, a quieter line gives the minutes after the hours ("et 40 min") or says "sans interruption". Under an hour, the counter counts minutes ("12 minutes"). The first minute of a journey reads "Ça commence", over "première minute", and the one after a lapse "Moins d'une minute": it never shows a zero. When the phone's time is before the start of the streak, "L'heure du téléphone semble fausse. Vérifie-la." takes the place of the number. The number is 121 points on the boards, and a smaller one keeps the same height, so that nothing under it moves. It is at most 14.5 % of the height of the window, so that a low screen keeps room for the rest, and gets smaller when the line would not fit the width, down to about 75 points for four digits on a 320 point screen. The unit keeps its proportion to the number. `counterType` in `src/features/home/counter-type.ts` computes the sizes, and its test measures the line with the font files from the first minute to 9999 days, in each language, from 320 points wide. Tapping the counter opens the "Parcours" tab.

What is not a number, "Ça commence" and "Moins d'une minute", is one phrase: one size, 44 points at most, weight 600, in the text color. It fills one line, and with large text takes two, cut between words, where that makes it much larger. It keeps the height of the numbers.

The number and its unit do not grow with the system text size, since they are already the largest text on screen. The line under them does. Screen readers read the counter as one sentence, such as "Série en cours, 7 heures 40 minutes".

### Text size

Text grows with the system text size. Above a text scale of 1.3, layouts change instead of clipping: the collection of the ranks shows 2 columns, a note in the journal has its date over it and a title of up to three lines, and the help rows stack. At any size, a segmented control keeps its labels whole: its segments go on one row while every label fits on one line, else in rows of two when there are four, else one per row. A navigation row puts its value under its label when both no longer fit on one line, so that neither breaks inside its words. A few texts sit in places of fixed size and grow only up to a cap: the streak counter, the breathing seconds and the numbers of the exercises (1, no growth), the days kept on the lapse screen (1.1), the wheel rows (1.2), the tab labels (1.3, and less where the longest one fills its tab; on iOS a long press shows them large), the breathing phase name (1.5), the calendar days (1.8). The name "flust" grows up to 1.3. The titles of screens grow up to 1.6, to about 54 points, and the other titles stop at that same size: those of sheets, the name of the current rank and of a new one, the title of an empty list, the day of a note and the welcome title. The title field of a note does not grow, to leave room to write, and is never smaller than the text of the note ([Note](#note)). A title also stops growing where its longest word fills the line, so that no word is broken. [Decision 0032](../decisions/0032-accessibility-pass.md) gives the reason for each.

## Layout

| Element           | Value                                                      |
| ----------------- | ---------------------------------------------------------- |
| Screen padding    | 20                                                         |
| Top padding       | 60                                                         |
| Cards             | Radius 20 to 22                                            |
| Touch targets     | At least 48 high, but for the days of a calendar, 44 by 44 |
| Disabled controls | Opacity 0.4 (pressed: 0.8)                                 |

Heights are minimums everywhere: a control grows with its text.

The title of a screen is 2 points under the row of its back button, whether it stays in place or scrolls with the content, so that it does not jump from one screen to another. The first screens, whose row holds the step, have 12.

Under the title of a screen with a back button, there are 24 points before a card, a row or a drawing, and 8 before a line of text, which belongs to the title, as on the message screens.

### Scrolling

Scrolling content never stretches at its ends on Android: the over-scroll effect of Android 12 and later is turned off on every scroll view and list. iOS keeps its default bounce. No scroll bar shows: the content goes up to the edge of what scrolls, and the bar would be drawn over the texts. Every scrolling container uses `ScrollView` from `src/ui/scroll-view.tsx`, which sets both once; ESLint rejects `ScrollView`, `FlatList`, `SectionList` and `VirtualizedList` imported from `react-native` elsewhere. The same file holds `SectionList`, for long lists in sections such as the journal. A list needed later gets its own wrapper in that file.

## Line drawings

The emblems of the ranks are petals made of fine lines: one closed curve with lobes, repeated from the inside out, each time larger and turned a little further. They are computed, never images, in one color, without a fill, and always decorative: screen readers skip them ([0067](../decisions/0067-line-drawings.md)).

| Drawing                         | Lobes                     | Lines                    | Line width, in points |
| ------------------------------- | ------------------------- | ------------------------ | --------------------- |
| Emblem                          | 3, 4, 6, 8, 12, by circle | 6 at 24 points, up to 48 | 0.6 to 1              |
| Locked emblem                   | Those of its circle       | The first and the last   | 1                     |
| Around the shield of the filter | 7                         | 32                       | 0.4                   |

A small emblem has fewer lines, about one for three points of its size: closer than that, they melt into a flat shape.

The breathing flower has no line. It has eight full petals, rounded at the tips, light near the heart and darker toward the edge, each one turned a little over the next. Its heart is a round hole in the color of the screen, which holds the words and keeps its size. It is computed too, and decorative ([0070](../decisions/0070-lines-that-move.md#update-2026-12-30-a-flower-with-full-petals)).

The waves are not made of lines: thin lines close to one another shimmer as they move ([0070](../decisions/0070-lines-that-move.md#update-2026-12-30-veils-of-silk-that-answer-a-tap)). A wave is four veils of silk from one edge of the screen to the other, translucent, that slide over one another. A veil is never thinner than 3 points. From one side to the other, each goes softly through three violets:

| Theme       | Deep      | Mid       | Bright    | Opacity                        |
| ----------- | --------- | --------- | --------- | ------------------------------ |
| Light       | `#5F3FD6` | `#7F5CF2` | `#9E84FF` | 80 % on the sides, 72 % inside |
| Dark        | `#5C46B0` | `#8B6EF0` | `#A38BFF` | 80 % on the sides, 72 % inside |
| Lock screen | `#5B3FBC` | `#6A4DCC` | `#7D61DE` | 34 % on the sides, 26 % inside |

The wave of home is not a chart: it says nothing, and the numbers around it say the days. It is the same at every rank. It fills the height that home gives it. A lapse says nothing through it either: it only leaves room for the line that shows that day. It [moves](#motion) while someone is there to see it, then rests, and its veils part where they are tapped.

The wave of the [lock screen](#lock) is the same, in a darker violet than the ground, and faint. It says nothing of the person to whoever holds the phone. It is decoration, under 3:1 on the violet even where the four veils lie over one another, and no text is over it.

The flower around a shield (`IconFlower`) is on the filter screen and the filter step of the onboarding, with 7 petals. On both, only its outline shows until the filter is on, in the outline color.

The loop is one ellipse, drawn 72 times as its center goes around a closed path and it makes half a turn. The welcome screen has it as a knot, in black, up to 353 points wide. It [moves](#motion). It takes only the height that the texts leave, and goes away under 120 points.

The [exercises](#exercises) of the urge screen are made of lines too. A tile of the puzzle has eight lines, 1.25 points wide in the outline color, and 2 points in the color of the wave once it is joined. A ring is six circles, drawn the same way. The wave to ride has the four veils and the colors of home, but one veil makes its crest and the others stay under it, so that it reads as a swell. A ball of 22 points in the text color rides the crest. In the list, each exercise has a drawing of 84 points, in the color of the wave.

On ["Prendre un moment"](#prendre-un-moment), the flower is the button of the breathing, and each tile shows a piece of its exercise: six tiles of the puzzle, four of them lit, and a ring.

Over each text of ["À lire"](#à-lire), the four veils of home have a shape that goes with it: calmer from left to right, narrow in the middle and open on both sides, up in the middle then down, or low all along, with swells shorter by a quarter.

No other screen has a drawing. A drawing stays where it is the subject, or the one image of a screen: home, the welcome screen, the lock screen, the breathing guide, the calm screen after "J'ai tenu", the exercises, "Prendre un moment", "À lire", the ranks and the state of the filter. A message, a setting or an empty list has its words.

## Motion

Nine drawings move: the breathing flower, the wave of home, the one of the [lock screen](#lock), the one of the [calm screen](#calm-screen), the wave to ride and the lines of the other [exercises](#exercises), the waves of ["À lire"](#à-lire), the flower of a new rank or seal, and the loop of the welcome screen. The emblems of home, "Parcours" and the collection, and the flower of the filter, stay still. `src/ui/motion.ts` has the values, and every movement uses them:

| Name              | Value                              | For                                         |
| ----------------- | ---------------------------------- | ------------------------------------------- |
| `durations.fade`  | 400 ms                             | A text that appears                         |
| `durations.open`  | 1,200 ms                           | A drawing that opens once                   |
| `durations.swell` | 14 s                               | One turn of a movement that repeats         |
| `curves.out`      | Cubic ease-out                     | What arrives. It never goes past its end    |
| `curves.inOut`    | Sine ease in and out               | What goes and comes back, such as breathing |
| `cruise`          | Constant speed between two `inOut` | A long movement, from rest to rest          |

- Nothing bounces, flashes or shakes, and no sound or vibration goes with a movement.
- A movement that repeats never stops at a turn: when one part of it turns back, another one is moving.
- What the person came to do never waits for a movement: buttons show and work from the first frame, and screen readers get every text at once.
- With Reduce Motion on, nothing moves and the final state shows at once. Nothing moves either on a screen that is covered, locked or in the background, the lock screen aside. A movement that is over draws nothing.

Each edge of the veils of home moves on its own, along slow periods that share no multiple, so the wave never comes back to the same movement. The veils stay in their height, even at their highest moments and after four taps in the same place, and 12 points stay free above and under it: they never reach "sans interruption", the line of a lapse or the rows. A short tap parts them there, by about 30 points, less in a low wave. The opening then runs to both sides and fades in about a second and a half, while the wave goes up to twice as fast. Several taps add up, four at most. A hold, a drag or a scroll does nothing to the wave, and is never held back. The wave goes on for 60 seconds after home came into view or after the last tap on it, then slows down and rests until a tap or a return. If home is left in the middle, the wave stays where it was, and leaves from there at the return ([0070](../decisions/0070-lines-that-move.md)).

As the breathing flower opens, its petals get longer, from 81 percent of their full reach to all of it, their shade spreads, and they turn by 12 degrees. It follows `curves.inOut` for the time of the phase, and rests while the breath is held. The drawing depends only on how open the flower is, never on the rhythm. When another rhythm is chosen, it closes from where it is in `durations.fade`, then opens with the new breath. The native driver moves two still images, the open flower and the closed one, and blends them: nothing is drawn again.

The flower of "Prendre un moment" opens and closes a little, between 52 and 92 percent, in turns of `durations.swell`. It leaves from rest, and rests again after four turns, a little more than a minute, until the screen comes back into view. With Reduce Motion on, it stays 80 percent open.

The wave of the lock screen moves like the one of home, at 60 percent of its speed. It leaves from rest, rests after 60 seconds too, and does not answer a tap. On the cover it is still.

The wave of the calm screen arrives high and quick, and settles in 6.5 seconds into nearly level veils that drift slowly. It rests like the wave of home, and does not answer a tap.

The wave over a text of "À lire" moves like the one of home while its text is in view, and rests after 60 seconds. The others wait. The one that goes up and down does it in 16 seconds. None answers a tap. With Reduce Motion on, all are still, that one at its highest, and "Suivant" changes the page without sliding.

The swell of the wave to ride goes by in 12.5 seconds. The wave rises or falls to the number that is chosen in about a second. Its ball goes to the finger along the crest, over all the veils, and drifts slowly from side to side without one. While it is ridden, it and the sentences go on for 5 minutes after the last touch, then stop together, until the next touch. At the other steps it rests like the wave of home, and wakes at another number or the next step. With Reduce Motion on, it is still, and the ball only goes where the finger is.

In the puzzle, a tile turns in 260 ms and its lines light up in 350 ms. Once the wave is whole, a light runs along it, 55 ms from a tile to the next. A ring that is touched grows by a quarter in 500 ms as it lights up.

The loop of the welcome screen makes two turns of 14 seconds, with 7 seconds to reach its speed and 7 to leave it: it turns by 8 degrees on each side, and gets smaller by 6 percent at most.

## Icons

The icons are those of [Lucide](https://lucide.dev), the family of the mock-ups ([0066](../decisions/0066-lucide-icons.md)). `src/ui/icons.tsx` names each one after its use and is the only file that imports the package. All have a stroke of 1.75 on a grid of 24, whatever their size: 21 points in a row or a button, 22 in the tab bar, 19 in a warning, 18 for a chevron and 16 in a tag, a chip or the mark of a choice. An icon never carries a meaning alone: the text next to it, or the label of its button, says it, and screen readers skip the icon.

An icon is there to act or to find, not to decorate:

- A button has one only when it shares or leaves the app.
- The rows of the settings and of home have one, since the lists are read at a glance. The rows of every other screen have their words.
- A tag has one for the country, the language or the time left.
- A warning has one, and a row that leaves the app has an arrow out in place of its chevron.

The mark of flust, the emblems, the seal, the notebook of the discreet mode, the app icons and the notification icon are flust's own drawings.

The action of a long press on flust's icon, "Respirer", has the "wind" icon of Lucide on Android, in grey (#5F5E68) on a light disk (#F2F2F4), and the "wind" symbol of the system on iOS. Neither has the accent color nor the symbol, in any mode.

## Controls

| Control           | Shape                                                                                                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Primary button    | Height 56, radius 17, filled. The icon of a button that shares or leaves the app is 19 points from the right end                                                                                                         |
| Secondary button  | The same shape, a 1 point outline in secondary text, no fill                                                                                                                                                             |
| Destructive       | The primary shape in the danger color, or a text button in that color                                                                                                                                                    |
| Text button       | Height 48, text color                                                                                                                                                                                                    |
| Compact button    | Height 48, pill, accent fill: "Enregistrer" of a note                                                                                                                                                                    |
| Pill button       | The shape of a compact button, on the surface color, its label in the text color and centered: what moves an exercise on, over the main button                                                                           |
| Round button      | 48 points wide and high, all of it a touch target, without an outline: back, close, the calendar. The icon lines up with the text at the edge of the screen. For a new note, a disk of 42 points in the text color       |
| Segmented control | Surface color, radius 14, padding 4. The chosen segment, radius 11, is on the panel color with an outline, its text in 600                                                                                               |
| Chip              | Height 48, pill, a 1 point outline. Chosen, it is filled with the text color and shows a check                                                                                                                           |
| Switch            | 46 by 28, knob 22. The accent when on, the knob on the right                                                                                                                                                             |
| Field             | Height 55, more with several lines, radius 14, a 1 point outline, its label above. With the focus: 1.7 points, in accent text                                                                                            |
| Row               | Height 57, a separator line under it and above the first of a group, no card. An icon on home and in the settings, label, value, then a chevron or a switch                                                              |
| Delete row        | A row in the danger color, without a chevron: "Supprimer la note"                                                                                                                                                        |
| Mood              | A tile of height 58, radius 16, 9 points apart, on the surface color, with a face of 35 points. Chosen: accent fill, bolder face                                                                                         |
| Selection field   | The shape of a field, with a chevron down at its end. It opens a sheet of options: the moment of a plan                                                                                                                  |
| Choice            | A card of height 59, radius 16, 8 points apart, with a mark of 23 points at its end, and a line under its label when the label alone does not say what it is. Chosen: accent surface, and a check on a disk              |
| Radio row         | A row with a mark of 23 points at its end. Chosen: a ring and a check in the text color                                                                                                                                  |
| Warning           | Radius 15, padding 15, an icon of 19 points at the top left, on the caution or danger surface. A first sentence can stand out, over the rest                                                                             |
| Slider            | A track of 6 points in the separator color, filled with the accent up to a thumb of 28 points, 48 points high to touch. What each end means is under it (15/400, secondary text). A drag or a tap chooses a whole number |
| Tag               | Height 36, pill, surface color, or caution surface for something to look at, an icon of 16 points when it has one. The touch target is 48 when it can be pressed                                                         |

A tap anywhere in a field, or on the card of a choice that is written, opens the keyboard, on its mark too.

The icon at the end of a button is hidden from screen readers. Above a text scale of 1.3 it gives its room to the label.

No state relies on color alone: a chosen chip and a chosen choice show a check, a chosen segment an outline, a chosen mood a bolder face and its number beside the label, a switch moves its knob, a field that has the focus gets a thicker outline.

### Data that may be old

The journal, the statistics and the reasons and plans are read again each time their screen comes back. If that read fails, what was there stays, under a notice: one sentence centered (body, secondary text) over "Réessayer" (text button). It does not scroll, so it is in view wherever the scroll is. Trying again hides nothing, and the notice goes with the next read that works. Screen readers hear it when it comes, and again after each new try that fails. It moves what is under it, so a tap that begins within 400 ms of its coming or going does nothing.

## Navigation

The tab bar has four tabs: Home, Journal, Journey ("Parcours") and Settings. The icon and the label of the active tab are in the text color, its label in 600, and a violet line of 30 by 3 points sits over it, at the top of the bar. The others are in secondary text.

Pushed screens have a header row with the back button on the left and, when there is one, an action on the right; the screen title sits under that row.

The emergency screen is not a tab. It is reached from the emergency button on the home screen.

The home header shows the [mark](#mark), 34 points wide, with the name next to it in the text color. The lock screen shows the symbol of the mark with the name under it, centered.

What has just come answers no tap for 400 ms: a new screen, the one uncovered under it, a sheet, a step of the onboarding. The second tap of a double tap then does nothing ([0048](../decisions/0048-router-per-root.md#update-2026-12-28-a-late-tap-does-nothing)). Scrolling, writing and the tab bar never wait. Everything that is pressed uses `Pressable` from `src/ui/pressable.tsx`, which sees to it; ESLint rejects the one of `react-native` elsewhere.

Full screens shown over the others (emergency, note, lapse, rank unlocked, "À lire", and what "Prendre un moment" opens) slide up from the bottom as cards, without the swipe to dismiss. The calm screen fades in, in the place of the urge screen. They are not native modals, which would sit above the lock cover. With Reduce Motion on, every screen fades in instead of sliding.

## Home

From top to bottom, with the screen padding of 20:

1. A header row placed like the screen titles of the other tabs, at the same top padding and 44 points tall: the brand lockup on the left (line height 40, so the letters are not cut on Android) and, on the right, a tag for the content filter. "Filtre actif" shows only when the filter screen says that the filter is on, "Filtre inactif" when it says that the filter does not protect, "Filtre sans réponse" when no resolver answers it on Android, "Filtre à régler" when Android cuts the internet with it, and "Filtre à vérifier" on the iPhone while flust cannot confirm it. The last four are on the caution surface, so that they never look like the first. There is no tag while the filter is off or its state is not known yet. The tag opens the filter screen and reads as a button. When large text or a narrow screen leaves too little room beside the lockup, it goes under it.
2. One block, without a card, centered vertically above the rows, with at least 12 points above and below it: the date ("Mardi 22 décembre", row style), the streak counter 18 points under it, and the wave 12 points under the counter. The wave takes the free height, up to its largest. What is left goes above and below the block, never between its parts.
3. Two rows: the current rank, then the check-in.
4. Pinned at the bottom, above the tab bar and outside the scrolling content: the "J'ai une envie" button, then the discreet "J'ai eu un écart" text button. The urge button is the most important action, so it is always on screen without scrolling, whatever the text and display size.

The week strip is not on home: it is on the "Parcours" tab, under the current rank.

The home screen does not scroll at the default text size on a phone from 667 points tall, the iPhone SE. When the content does not fit, the wave gets lower, from 234 points on a 390 point wide screen down to 40, then the content above the pinned buttons scrolls, and the header and the buttons stay in place. An Android phone needs 690 points with the gestures of the system and 720 with its three buttons, whose bar takes more. Below that, such as at 640, the content may scroll.

On the day of a lapse, the wave gets lower by the line that shows under it, so that nothing scrolls and every row is whole, at the default text size, on a phone from 360 by 780 points. The content scrolls that day on a lower one: the iPhone SE, 375 by 667, and an Android phone of 411 by 731 or 360 by 740 points, or of 360 by 760 with the three buttons of the system. On a very tall one, the wave keeps its full height, and the block of the date, the counter and the wave goes up by half the height of the line.

`fitHome` in `src/features/home/home-fit.ts` gives the height of the wave from the height measured between the header and the pinned buttons and the measured heights of the texts and the rows, at any text scale, and its tests cover each case.

Beyond the default text and display size, nothing is cut. When the pinned block, the urge button and the lapse link with their gap, takes more than 30 % of the window height, only the urge button stays pinned: the lapse link moves to the end of the scrolling content, under the rows ([0050](../decisions/0050-layout-matrix.md)).

The row of the check-in has a pen and one line: "Comment ça va aujourd'hui ?", or "C'est noté pour aujourd'hui" once today's check-in is saved. It opens the check-in and is read as one button. A missed check-in never looks like a failure.

After several low mood check-ins, a card comes first in the scrolling content, over the date: surface color, radius 22, the suggestion in text color with a close button on its right, the emergency line in secondary text (15/400, line height 22), then "Numéros d'aide", a secondary button as wide as the card, which opens the help screen. No red, no accent, no animation. Closing it hides it until the next local day.

Someone who is not well must see it without looking for it. It is whole without scrolling on a phone from 375 by 667 or 360 by 780 points, at the default text size. The wave goes away while the card shows and leaves it less than 40 points: only a large phone keeps both. The rows then scroll on the lower phones. Above a text scale of 1.3, "Numéros d'aide" comes first in the card, beside the close button, so that it is in view on a screen of 320 by 711 points at 2.0.

Until local midnight after a lapse is logged, and at least an hour, one line shows between the wave and the rows: "C'est bien de l'avoir noté." (15/400, secondary text), followed by the "Annuler l'écart" text button (15/500, underlined, 48 points tall). It is one row at the default text size, and the button goes under the text when both no longer fit. If the undo fails, a second line says so. Nothing is added under the text button of the lapse. When the lapse is later than the phone's time, the line stays, it gives the date instead, "Écart du mardi 17 novembre 2026, 21 h 14.", and the button opens a sheet, "Annuler cet écart ?", with "Garder l'écart" first. No red, no record streak, no animation.

### Rank row

The 24 point emblem of the rank in the place of an icon, its name (row style) and, under it, the total of clean days out of those of the next rank, in secondary text (detail style). The row opens the "Parcours" tab.

| Moment             | Name                               | Second line                               |
| ------------------ | ---------------------------------- | ----------------------------------------- |
| Before day one     | Premier rang                       | "Source dans 16 h 20"                     |
| With a next rank   | Current rank                       | "54 jours cumulés sur 60, puis Écume"     |
| At Ocean           | Océan                              | "400 jours cumulés sur 730, puis An II"   |
| With a yearly seal | "Océan, an II", then the seal mark | "740 jours cumulés sur 1095, puis An III" |

The total is the real one. Each streak counts its own whole days, so a lapse can take one from the total and leave it under the days of the rank, which is kept. Before day one, the emblem is the first rank's, locked. Screen readers read the row as one button, such as "Rivage, 54 jours cumulés sur 60, puis Écume", and the year of a seal as a number.

## Ranks

The "Parcours" tab ("Journey" in English) shows where the person stands, and leads to the collection of the ranks, to the statistics, to a moment to take and to short texts. From top to bottom, in a scrolling screen with the screen padding of 20 and 24 points between blocks:

1. The "Parcours" screen title and, on the right, a round button with a calendar, which opens the statistics: the calendar of clean days is at their top.
2. The rank, centered: its emblem, 200 points wide at most and a quarter of the height of the window, and its name (current rank name style). With a yearly seal, the name reads "Océan, an II" and the seal mark sits at the center of the emblem.
3. The total on the left ("54 jours cumulés", 15/600), the threshold of the next rank on the right ("60 jours", detail), the graduated bar, then "Encore 6 jours avant Écume." (detail, secondary text). Before day one: the first rank, locked, "Premier jour", "24 heures" and "Source dans 16 h 20". From Ocean on, the line is about the current year only, like the bar: "70 jours cumulés depuis l'an II" ("depuis Océan" in the first year), "365 jours", then "Encore 295 jours avant l'an III.". The whole total is on home and in the statistics.
4. The week strip.
5. Four rows between lines: "Tes 12 rangs", which opens the collection, "Statistiques", "[Prendre un moment](#prendre-un-moment)" and "[À lire](#à-lire)".
6. The rule, "Un écart ne te fait pas perdre ton rang." (16/400, line height 24, secondary text).

Nothing says that a row is hidden under the tab bar, so the emblem gets smaller, down to 96 points, until the four rows show without scrolling at the default text size: 161 points on an iPhone of 402 by 874. The content goes right up to the tab bar, without the padding of the screen, so that a row cut there shows that there is more. On a lower screen or with larger text, the tab scrolls. The rule comes after the rows, and can need a scroll.

The graduated bar has one mark for each hour of the first day, then for each day up to the next rank. Past 60 days it has 60 marks, each worth several days, and from Ocean on it shows the days of the current year. Marks are 18 points tall, every fifth one 24, 2 points apart. The filled ones have the color of the circle and the others the separator color. A mark is filled once all of its time has passed, so the bar is never full before the rank is reached. It is decorative: the texts around it say the same numbers, and screen readers read the rank, the total and what is left as one label.

### Collection

A screen pushed over the tabs: the back button and, on the right, a tag with the number of ranks reached ("6 sur 12"), the "Tes rangs" title, then, scrolling, the ranks of each circle between lines, and the next rank, "Prochain rang, Écume à 60 jours cumulés." (detail, secondary text). Once every rank is reached, the last line gives the next yearly seal.

The circles have no name: the color and the number of petals tell them apart. Their ranks are in three columns, or two above a text scale of 1.3, and a short line starts at the left. A cell has the 60 point emblem, the name (label style) and the threshold (caption, secondary text). Once the first yearly seal is reached, the Ocean cell has the seal mark after its name.

| Rank         | Emblem           | Name                 | Outline                    |
| ------------ | ---------------- | -------------------- | -------------------------- |
| Unlocked     | Its circle color | Its name, text color | None                       |
| Current      | Its circle color | Its name, text color | 2 points, its circle color |
| Next         | Locked           | Its name, secondary  | None                       |
| Other locked | Locked           | "???", muted color   | None                       |

Emblems are drawn as [petals](#line-drawings). See [ranks](../product/ranks.md#emblems) for what each one looks like. Each cell is read as one label: name, state and threshold, such as "Rivage, rang actuel, 45 jours", or "Rang verrouillé, 90 jours" for a rank whose name is not shown.

### Week strip

The last 7 local days, today on the right. Each day is a 28 point circle with its weekday initial under it (label style). The initials come from the platform's locale data in the app language.

| Day                | Circle                                | Initial        |
| ------------------ | ------------------------------------- | -------------- |
| Clean              | Accent fill with a check in on-accent | Secondary text |
| Today, in progress | Ring in the text color, 3 points      | Text color     |
| With a lapse       | Separator ring, 2 points              | Secondary text |
| Before the start   | Separator ring, 2 points              | Muted          |

A day with a lapse keeps a neutral ring like the days before the start: the strip never uses red or crosses, and only clean days stand out. Today turns to the separator ring once a lapse is logged. Days change at local midnight. Screen readers read the strip as one summary, such as "6 jours propres sur les 7 derniers".

## Statistics

A screen pushed over the tabs, from the "Parcours" tab: the back button and the "Statistiques" title, then, scrolling, with 24 points between blocks, each under its section label. Everything is computed on the phone ([0059](../decisions/0059-statistics.md)).

1. "Jours propres": a calendar card like the date picker's (surface, radius 20, thin side padding so that seven 44 point cells fit a 360 point screen). The month in the middle (row style), arrows on each side to the previous and next months, from the month the journey started to the current one, disabled at both ends. The weekday initials, then the days (calendar day style) in 36 point circles, with the week strip's states. Days before the start, like days to come, have no ring, so that a whole month stays easy to read. Under the grid, "23 jours propres en novembre 2026" (body, secondary text), and nothing for a month without a clean day.

| Day                | Circle                    | Number         |
| ------------------ | ------------------------- | -------------- |
| Clean              | Accent fill               | On-accent, 600 |
| Today, in progress | Text color ring, 3 points | Text color     |
| With a lapse       | Outline ring, 2 points    | Secondary text |
| Before the start   | None                      | Muted          |
| To come            | None                      | Muted          |

2. Two figures side by side, with a line between them, or one above the other above a text scale of 1.3: "En cours", the streak, and "Cumul", the total of clean days. The label (detail, secondary text), then the number and its unit on one line, like the streak counter but with a unit of 0.4 times the number, both figures at the same size, 44 points at most and up to 1.3 times that with large text. Under them, a caption in the muted color: "Le calendrier suit les dates. Pour ta série et ton cumul, un jour compte après 24 heures." Before the first whole day, the total does not show, nor does the streak in its first minute, which the list below gives. The caption is there as soon as one of the two figures is. When the phone's time is before the start of the streak, a line says that it seems wrong, in place of the figures and of the streak in progress.
3. "Séries": rows between lines, without a card, latest first. Each row has the dates on the left (row style), "Depuis le 12 novembre" for the streak in progress, "Du 3 novembre au 12 novembre" for an earlier one, "Le 3 novembre" when it began and ended the same day, with the year when it is not the current year, and the length on the right in 600 with its unit in secondary text, "9 jours", or "5 h 20" under a day and "40 min" under an hour. The streak in progress is in accent text, the others in text color. The rows are not buttons. After ten rows, "Voir les plus anciennes" (text button) shows the rest. No record is named.
4. "Envies": one sentence (paragraph, text color), without a card: "Tu as tenu 12 fois, dont 3 ce mois-ci.", "Tu as tenu 12 fois." when there is none this month, "Tu as tenu 3 fois ce mois-ci." when they all are. Under it, a caption in the muted color: "En l'espace de 20 minutes, flust ne compte qu'une envie." Before the first one, in the place of both, "Quand tu touches "J'ai tenu" pendant une envie, c'est gardé ici." (body, secondary text). No percentage, no target and no zero.
5. "Ce qui revient souvent": a card of up to five rows: the moment (body) and its count on the right (600), over an 8 point bar in gold on the separator track, its length relative to the most frequent. Then the label "Lieux" (label style) and the places the same way. A part that has fewer than three lapses or check-ins to count is replaced by "Pas encore assez pour y voir clair." (body, secondary text).
6. "Heures plus dures": a card. When one slot holds strictly the most events, "C'est souvent plus dur entre 20 h et minuit." first. Then six rows, "0 h à 4 h" to "20 h à minuit" in the phone's time format, with their count and gold bar as above, and a caption under them, "D'après tes écarts et les fois où tu as ouvert flust pour une envie." (caption, muted). Under three events, the same line as above.
7. A suggested reminder, only when there is one ([0072](../decisions/0072-reminder-suggestion.md)): a card right under the hours, without a label. "Le dimanche, c'est souvent plus dur entre 20 h et minuit." (paragraph, text color), "5 semaines sur les 8 dernières, d'après tes écarts et les fois où tu as ouvert flust pour une envie." (body, secondary text), "Tu veux un rappel juste avant, le dimanche à 19 h 30 ?" (paragraph), or, for any day, "Quand c'est dur, c'est souvent entre 20 h et minuit." and "Tu veux un rappel juste avant, tous les jours à 19 h 30 ?", then "Oui, je veux bien" and "Non merci", both secondary buttons, so that neither answer is pushed. After a yes, a line takes the place of the card, and is announced: "C'est noté. Ton rappel est dans les réglages de flust, sous Rappels." When an answer cannot be stored, the card stays, with "Ça n'a pas été enregistré. Réessaie.", announced. When notifications are refused, "Les notifications de flust sont bloquées." and "Ouvrir les réglages" (secondary button) come above the two answers.

Gold, the color of moments, is used for contexts and hours, and violet only for clean days and the streak in progress. Nothing is red, a day with a lapse has a grey ring in the outline color, which stands out from the days without a ring, and the calendar never shows a cross. The calendar's count and the total can differ, since they count days differently: the line under the two figures says what each of them counts.

While urges, contexts and hours load, their places are empty. When they cannot be read, one card, "Impossible d'afficher la suite." with "Réessayer" (text button), replaces the three sections; the calendar and the streaks, which come from the journey already loaded, stay. If reading them again fails later, they stay too, under the [notice of old data](#data-that-may-be-old) "Tes statistiques ne sont peut-être pas à jour.", between the title and the scroll.

Screen readers read each day as one label, "12 novembre, jour propre", "13 novembre, écart noté", "14 novembre, aujourd'hui", the days before the start and to come with their date only; each streak as "Du 3 novembre au 12 novembre, 9 jours"; each bar as "Le stress, 3 fois"; each slot as "20 h à minuit, 4 fois". The weekday initials and the bars are hidden from them.

## Rank unlock screen

A full screen, without the tab bar. A round close button at the top left and the two buttons at the bottom stay in place, and what is between them scrolls when it is higher than the free space. Centered there, from top to bottom: "Nouveau rang" (section label, in the color of the circle), the emblem, 302 points wide at most and 36 % of the height of the window, or 20 % above a text scale of 1.3, the rank name (44/700), then the total clean days, "60 jours propres" (16/400, line height 24, secondary text). Other ranks unlocked at the same time are listed below in body text, such as "Aussi débloqués, Ruisseau, Rivière". At the bottom, the "Continuer" button, filled with the color of the circle, and the "Voir tes rangs" text button, which opens the collection.

The flower opens once, from its center, as soon as the screen has slid in: its petals lie on one another, then unfold in 1.2 seconds, the outer ones last, and come to rest. "Nouveau rang", the name and the lines follow with a light fade, 80 milliseconds apart. The buttons are there from the first frame. It plays once for each opening of the screen: leaving flust, the lock or another screen over it leaves the flower open. With reduce motion on, everything shows at once ([Motion](#motion)). Screen readers announce "Nouveau rang, Écume" when the screen opens.

### Yearly seal

The seal mark is a small round seal, 16 points beside a name, and 11 % of the width of a large emblem, at its center: a round seal with two ribbon tails under it, in the color of circle V, with a ring cut out in the background color. It is drawn for flust and hidden from screen readers, since the name already says the year.

When a seal is reached, home shows the rank unlock screen with "Nouveau sceau" (section label), the Ocean emblem with the seal mark in the free space at its center, "Océan, an II" (44/700), then "730 jours propres" (16/400, line height 24, secondary text). The buttons and the opening are the same, and the seal mark appears with the label.

This screen is violet in both themes, with dark icons in the system bars: the violet of the mark, `#A38BFF`, behind texts in `#0C0914` and `#302449`, an emblem in `#36246B` and a black button. It only shows for a seal alone.

Screen readers announce "Nouveau sceau, Océan, an 2". A seal reached together with a rank, such as after an onboarding that starts more than two years back, shows the rank's screen alone, with the name "Océan, an II".

## Emergency screen

A full screen without the tab bar, dark in both themes, with the system bars of the dark theme. What opens over it, such as a note, the help screen or the lock, has the theme of the app. A scrolling column with 12 points between blocks, less around the title and the rhythm, whose buttons bring their own room:

1. A header row: the close button on the left, the countdown on the right (a tag with a timer). It shows whole minutes, rounded up, from "20 min restantes" down to "0 min restante". Screen readers read it in words, such as "Encore 19 minutes".
2. "Respire, ça va passer" on one centered line (heading style), a header for screen readers. Once the countdown reaches zero, "C'est passé ?" (row style) appears under it and is announced once.
3. The name of the rhythm (text button style, secondary text) and a chevron down, centered, 48 points high. It opens a sheet, "Rythme", with the three rhythms as choices, each with a line that says what it is (detail, secondary text): "Longue expiration", the default, "Régulière" and "Carrée". A choice applies at once, starts a new breath and is remembered ([0074](../decisions/0074-more-ways-through-an-urge.md)). Screen readers read "Rythme, Longue expiration".
4. The breathing guide: a [flower](#line-drawings) with eight full petals in the breath colors, as wide as the screen less its padding and 315 points at most, less on a low screen (below). It opens on the inhale, rests while the breath is held and closes on the exhale, down to 81 percent of its size. Its heart, a disk in the background color, holds the phase name (17/400) and the seconds left in the phase (44/500). It takes 42 percent of the width of the flower, and 128 points at least, more with a larger phase name, up to its cap, so that every word stays 12 points away from the petals at every moment, and about twice that in French (`test/breathing-fit.test.ts`). The heart and its text do not move. With reduce motion on, the flower stays open and only the text changes. Screen readers hear the rhythm once, when the screen opens and when another one is chosen, such as "Inspire 3 s, encore 1 s, expire 6 s". The guide is one element, "Guide de respiration", whose value is the phase name; screen readers read the phase again as it changes only while that element has focus, and never the seconds.
5. "Ton plan", or "Tes plans" with several (section label, secondary text), then one sentence per plan (20/600, text color). At the right end of the line of the first label, which is "Tes raisons" when there is no plan, "Masquer" (text button style, secondary text) hides the plans, the trusted person and the reasons (below).
6. For someone with a [trusted person](#trusted-person), "Écrire à Léa": a pill button on the surface color, 48 points high and as wide as the column, with a message bubble at its end, which goes away with large text. It opens the messages app. When nothing opens, a line under it gives the number, as on the [help screen](#help). Without a plan, "Ta personne de confiance" (section label) is over it, on the line of "Masquer".
7. "Tes raisons" (section label), then one line per reason (16/400, text color).
8. "Souvent, ça retombe en quelques minutes. Parfois, c'est plus long." (15/400, line height 22, secondary text).

Pinned under the column:

1. Three quick buttons side by side, on the surface color with the radius of a button, 52 points high, with a 14/500 label: "M'occuper", as wide as its text, which opens the [exercises](#exercises), "Écrire", as wide as its text too, which opens a new note over the screen, and "Parler à quelqu'un", on the rest of the line, which opens the help screen over the emergency screen, which keeps running underneath. It is for dark thoughts rather than urges, and says so: "Idées noires ?" (13/400, secondary text) sits over its label, and screen readers read "Idées noires ? Parler à quelqu'un", then, as its hint, "Ouvre les numéros d'aide", or "Ouvre les numéros d'aide et ta personne de confiance" when there is one and they are not hidden.
2. "J'ai tenu" (primary) and "J'ai eu un écart" (text button).

Someone opens this screen in a hard moment. On a phone from 360 by 780 points, at the default text size, the flower, a plan of three lines, the quick buttons and the two exits show together without scrolling: the flower gives up some of its size for that, down to the least that leaves 20 points of petals around its heart once it is closed (`flowerSize`). Above a text scale of 1.3, or on a screen with less than 480 points inside its padding, the exits alone stay pinned. The help then goes over the flower, alone on its line, so that it is whole without scrolling on a screen of 320 by 711 points at a text scale of 2.0, the three buttons of the system included, and "M'occuper" and "Écrire" go right under the flower, side by side when they fit.

The plans, the trusted person and the reasons only show when they have content, and "Masquer" when there is at least one of them. They come together. The person alone can come later: they move nothing that is pressed, and their button alone drops a tap that begins within 400 ms. Once they are hidden, one line stays in their place: "Tes plans et tes raisons" (section label) and "Afficher" at the right end. The button is 48 points high without making its line higher than the label, so that the plan stays where it is. With large text, it goes under the label, at the same end. Screen readers read "Masquer mes plans et mes raisons" or "Afficher mes plans et mes raisons", stay on the button after a tap and hear "Tes plans et tes raisons sont masqués." or "Tes plans et tes raisons sont affichés." With a trusted person, the button reads "Masquer mes plans, mes raisons et ma personne de confiance", then "Tes plans, tes raisons et ta personne de confiance sont masqués." is heard; the button that shows them again reads the same as without a person, so that nothing tells that there is one. With a trusted person and neither a plan nor a reason, the line is "Ta personne de confiance", and the button reads "Masquer ma personne de confiance" or "Afficher ma personne de confiance".

The choice to hide them is remembered. Nothing of them shows before it is read, neither the texts, the name nor the line, so that what is hidden never appears for a moment. When it cannot be read, they stay hidden and the button shows them.

## Exercises

They take the place of the breathing inside the emergency screen ([0074](../decisions/0074-more-ways-through-an-urge.md)), dark like it. All of them have the same frame:

- A header row that stays in place: the back button, "Revenir à la liste" or "Revenir à la respiration" for screen readers, and the countdown.
- A title in the middle (heading style, a header for screen readers, read when it changes), then one line under it (16/400, line height 24, secondary text). Both scroll with the rest, and each step or new puzzle starts from the top.
- What the exercise holds, in the height that is left, then a pill button that moves it on.
- Pinned at the bottom, "J'ai tenu" (primary) and "Parler à quelqu'un" (text button). They are there at every step.

**"Fais autre chose un moment"**, the list: three rows with a separator between them, centered in the height. Each has its drawing, its name (20/600) and a line (15/400, secondary text): "Relie l'onde", "Un petit puzzle pour occuper les yeux et les mains"; "Surfer l'envie", "La regarder passer sans la suivre"; "Reviens ici", "Un moment avec tes cinq sens". Above a text scale of 1.3, the drawings go away.

**"Relie l'onde"**: "Tourne les morceaux jusqu'à n'avoir qu'une seule onde.", then the tiles, square and side by side without a gap, 74 points at most and 48 at least. Lines come from the left edge of the screen to the first tile, lit, and go from the last one to the right edge. The tiles that the wave reaches from the left are lit. Once all of them are, the line says "Tout est relié." and "Une autre" appears, in a room that was kept for it.

**"Surfer l'envie"**, in four steps, with the wave always in the middle, 270 points high at most and 120 at least:

1. "Ton envie est forte comment ?", "Donne-lui un chiffre, comme tu la sens.": the number (72/600), the slider from "Presque rien" to "Très forte", which starts at 7, and "Surfer".
2. A sentence for 7 seconds, then the next one, over "Suis l'onde du doigt.", and "C'est bon" whenever the person wants. The title keeps the room of the highest sentence, at any text size, so that the wave and the button stay where they are.
3. "Et maintenant ?", "Le chiffre qui te vient.": the slider, from the first number, and "Voir".
4. "De 9 à 5.", "C'est toi qui l'as mesuré."; "Toujours 7.", "Tu peux refaire un tour, ou essayer autre chose."; or "De 4 à 8.", "Ça arrive. Refais un tour, ou parle à quelqu'un.". No color and no sign tells them apart. Then "Refaire un tour".

**"Reviens ici"**: a number (104/600), what to notice as the title, such as "choses que tu vois", then a ring of 84 points for each, three in a row at most. A ring that was touched stays lit. The next sense comes 750 ms after the last ring, or with "Passer". At the end, "Tu es là." and "Prends ton temps." over five lit rings, and "Recommencer".

## Prendre un moment

A screen pushed over the tabs from "Parcours", for any time: the breathing and two of the exercises, without an urge ([0074](../decisions/0074-more-ways-through-an-urge.md#update-2026-12-30-a-moment-at-any-time)). It is dark in both themes, and so is what it opens: the petals of the flower only have colors for a dark ground, and a light screen between "Parcours" and the breathing would flash. From top to bottom:

1. The back button, then "Prendre un moment" (screen title), which stay in place. The rest scrolls when it has to.
2. "Quand tu veux, même sans envie." (16/400, line height 24, secondary text).
3. The [flower](#line-drawings), in all the height that is left, as wide as the content at most, with "Respirer" (20/600) in its heart. The whole of it is a button. On a low screen, or with large text, it gets smaller, down to the least flower of the urge screen.
4. "Touche la fleur pour commencer" (15/400, line height 22, secondary text), centered. Screen readers skip it, since the flower is read as "Respirer", a button that opens a breathing guide.
5. Two tiles side by side, 12 points apart, on the surface color with a radius of 22: a drawing from one side to the other, two thirds as high as it is wide and 140 points at most, the name (17/600), then a line (15/400, secondary text). "Relie l'onde", "Un petit puzzle"; "Reviens ici", "Avec tes cinq sens". Above a text scale of 1.3, they go one under the other, without their drawings.

What they open has a close button at the top left, and "Terminer" (primary) pinned at the bottom. Both come back here.

- **"Respirer"** (heading style, centered): the flower and its words as on the [urge screen](#emergency-screen), as large as the content and the height allow, then the three rhythms in a segmented control, "Longue", "Régulière" and "Carrée", and one line for the chosen one (15/400, line height 22, secondary text): "Deux inspirations, puis une longue expiration", "Inspire 5 secondes, expire 5 secondes" or "Quatre temps de 4 secondes". The line always takes the height of the longest of the three, so that the flower does not move from one to another. The choice is the one of the urge screen. No countdown, no plan, no "J'ai tenu".
- **"Relie l'onde"** and **"Reviens ici"**: the [exercises](#exercises), unchanged. "Surfer l'envie" is on the urge screen only.

## À lire

A full screen over "Parcours", with four short texts, one page each, to turn with a finger or with the button ([0076](../decisions/0076-short-texts.md)). It is dark in both themes, like "Prendre un moment", and always opens on the first text. From top to bottom:

1. The close button and, on the right, "1 sur 4" (15/500, secondary text), which stay in place. Screen readers say "Texte 1 sur 4".
2. A [wave](#line-drawings) from one edge of the screen to the other, in the height that the text leaves, 236 points at most and 120 at least. Above a text scale of 1.3 it is not drawn.
3. The title (screen title) and the text (19/400, line height 30). They keep a room of 352 points, the height of the longest text on a screen 390 points wide, so that the titles are at the same height from one page to the next.
4. A row between lines that opens under itself, as "En savoir plus" does: "Ce qu'on sait", or "Où aller en France" for the fourth text, on a phone whose region goes with France. It is closed each time the screen opens. The wave gets lower to make room for it, then the page scrolls.
5. Four dots of 7 points, 8 points apart. The one of the page is violet and 22 points wide, the others are in the panel color. Screen readers skip them.
6. "Suivant" (primary), then "Terminer" on the last page, which closes. The dots and the button stay in place at any text size.

Each page scrolls on its own. Screen readers only find the page in view. When it changes, the new place and title are said once, and the focus stays on the button.

## Calm screen

After "J'ai tenu", in the place of the emergency screen, and dark in both themes like it. Centered in the free space: "Tu as tenu." (44/700, a header for screen readers), "Prends ton temps." (16/400, secondary text), then a [wave](#line-drawings) from one edge of the screen to the other, in the height that the texts leave, 340 points at most, that arrives agitated and [calms down](#motion). Under 100 points, it is not drawn. With large text, the texts scroll.

Pinned at the bottom, "Revenir à l'accueil" (primary) works at once. It reads "Revenir" when the screen under it is not home. The screen says only what the person has just said. It never says that the urge is over.

## Lapse screen

A full screen without the tab bar. The back button, then, scrolling:

1. "Ça arrive" (screen title).
2. What is kept, without a card: the total of clean days (56/700) over "jours propres, conservés" (row style), beside the 96 point emblem of the rank kept, then "Ton rang reste Rivage." (16/400, secondary text). The emblem goes under the number above a text scale of 1.3 or from four digits, so that no word is broken. Then the streak that just ended, on one line in secondary text, such as "12 jours sur cette série", or "3 h 05 sur cette série" for one shorter than a day, "40 min" for one shorter than an hour. A first streak is the total already shown, so it is left out. Never the record streak, and never a zero: the total shows from the first clean day, the rank once there is one, the streak from its first minute. With none of them, "Ce qui s'est passé" comes right under the title.
3. "Ce qui s'est passé" (section label): "Quand" (a "Maintenant / Plus tôt" segmented control, then the start step's calendar and time steppers for an earlier time, each stepper with its value over its two buttons of 48 points), then "Ce qui a joué" (section label), with "Si tu veux" at the end of its line, over the chips of the risk moments, then the "Où" row and its value.
4. "La prochaine fois" (section label): the plan editor of the onboarding, prefilled with the current plan.

The "Enregistrer" primary button stays at the bottom, above any error message: every question is optional, so it logs the lapse from the first moment. No other button logs it, so there is nothing to choose between. Nothing on the screen is red. Going back after writing an action opens the sheet of the note screen, "Quitter sans enregistrer ?" over "Ce que tu as écrit sera perdu." ([Note](#note)). Choices alone are left without a question.

## Check-in

A screen pushed over the tabs, without the tab bar. A header row holds the back button on the left and the date on the right ("Jeudi 13 novembre", section label, text color). Below it, scrolling, with 24 points between blocks, each under its section label in the text color:

1. "Comment ça va ?" (screen title).
2. "Humeur": five faces on tiles, from a mouth bent down to a mouth bent up, 1 to 5. Every face has the same color, the text color, and none is green or red. The chosen one is on the accent, in the on-accent color, with a bolder stroke, and its number shows at the end of the label's line, such as "4 sur 5" (detail style, secondary text). "Pas bien" and "Très bien" sit under the ends (caption, secondary text). Screen readers read each tile as a radio button, such as "1 sur 5, pas bien".
3. "Une envie aujourd'hui ?": a segmented control, "Aucune", "Légère", "Forte", "Intense", the chosen segment on the panel color, with an outline.
4. "Ce qui a joué": the chips of the eight risk moments.
5. "Note", the label of a field that starts with one line and grows with the text, with the placeholder "Tu veux ajouter quelque chose ?".

At the bottom, the "Enregistrer" primary button, under a message when the check-in could not be saved. Nothing is chosen when the screen opens, so no answer is suggested. The button is disabled until a mood and an urge level are chosen. The check-in never mentions a lapse. Going back after writing in the note opens the same sheet as the [note screen](#note), with "Tes derniers changements seront perdus." when that note was already saved. Choices alone are left without a question.

## Journal

A tab screen. A header row holds the "Journal" screen title on the left and the new note button (a plus on a disk of the text color) on the right. Below it, a scrolling list of notes in sections:

- "Cette semaine", then "Semaine dernière", then one section per month, such as "Octobre", with the year when it is not the current one ("Octobre 2025"). Section titles are section labels in secondary text, 24 points above them.
- Each note is a row at least 96 points high, on the background of the screen, with 18 points above and under it and a separator line between two notes of a section. On the left, in a column of 44 points, its day ("12", 24/600, text color), then its month ("nov.", caption, secondary text). On the right, its title if it has one (card title, one line), then the start of its text on up to three lines (15/400, line height 22, secondary text, or the text color when the note has no title). Above a text scale of 1.3, the date goes over the note, on one line, and the title takes up to three lines. Screen readers read a row as one button: the date in words ("Mercredi 12 nov."), the title, then the text.

Notes belong to the week or month of the local day they were written on. Weeks start on the first weekday of the device's region. The groups follow the current day, so they move at midnight. Blank lines in a note's text do not show in its row.

With no notes, the list gives way to "Aucune note" (empty title) over "Tes notes s'afficheront ici." (16/400, line height 24, secondary text), centered in the free space over an "Écrire une note" primary button. The two texts scroll when large text needs more room, and the button stays. If the journal cannot be read, the same place shows a calm message and a "Réessayer" secondary button. If reading it again fails while notes are on screen, they stay, under the [notice of old data](#data-that-may-be-old) "Le journal n'est peut-être pas à jour.".

The search, the pinned note and the "Tout / Notes / Bilans" filter of the mock-ups are proposals that flust does not have: it shows none of their controls. The video button and the "Tout / Notes / Vidéos" filter of the older board come with the video journal, which is kept as an idea ([Features](../product/features.md#video-journal)).

## Note

A full screen without the tab bar, for a new note and for editing one. A header row holds the close button on the left and the "Enregistrer" compact button on the right. Below it, scrolling:

1. The date and time (detail style, secondary text), such as "Jeudi 13 novembre, 22 h 14", with the year when it is not the current one. Times follow the device's 12 or 24 hour setting, like the time pickers. A new note shows the current time until it is saved; a saved note shows the time it was written at, with the UTC offset of that moment, so it reads the same after travel.
2. The title field, "Titre, si tu veux" as placeholder, in the screen title style. It wraps on as many lines as it needs. A new note has the size of a screen title, 34 points. A saved note that opens with a title longer than about three lines, or with a word wider than the line, has a smaller size, down to 24 points or to the size of the note's text, whichever is larger. The size stays the same while the title is written. The return key goes to the text, and a pasted line break becomes a space. At most 120 characters, counted in UTF-16 units like the field's `maxLength`, so an emoji can count twice.
3. The text field (19/400, line height 30), at most 10,000 characters, counted the same way. It is as high as its text, and a tap in the free space under it opens the keyboard with the cursor at the end. While the cursor is at the end of the title or of the text, the screen scrolls so that the line being written stays above the keyboard and the prompts: at a text scale of 2.0 on a 320 by 711 screen, with a keyboard of 280 points, two lines of text or three of a title are in view.
4. Under the text of a saved note, "Supprimer la note", a delete row between two lines. It is at the bottom when the text is short, and scrolls with it, so it can be reached with the keyboard open.

At the bottom, the only part that stays above the keyboard: "Pour commencer" (section label, secondary text) over a row of chips that scrolls sideways to the screen edges: "Qu'est-ce qui t'a fait du bien ?" and "Demain, je...". Each chip is a button that adds a starter line on a new paragraph, such as "Ce qui m'a fait du bien, c'est ", and puts the cursor after it. A starter that no longer fits is not added, and a message says so. Error messages show above the chips.

"Enregistrer" is disabled while nothing has changed or the note has no text: the title alone is not a note. Leaving with unsaved changes opens a sheet, "Quitter sans enregistrer ?", which says "Ce que tu as écrit sera perdu." for a new note and "Tes derniers changements seront perdus." for an existing one, with "Continuer à écrire" (primary) and "Ne pas enregistrer" (text button). Deleting opens a sheet, "Supprimer cette note ?", which says the note is erased from the phone for good, with "Annuler" (primary) and "Supprimer" (red text button). Sheets use the background color with a separator border at the top, radius 22. Their text and their options scroll when they are higher than the screen leaves, with the line and the chevron of the [message screens](#safe-mode) over the buttons until their end. Only a destructive confirmation is red; the sheet for leaving unsaved changes is not.

When an edited note was deleted meanwhile, saving says "Cette note n'existe plus. Enregistre ton texte comme nouvelle note." with an "Enregistrer comme nouvelle note" secondary button.

A note that cannot be opened shows the close button and a calm centered message instead of the editor: "Cette note n'existe plus." when it is gone, or "Impossible d'ouvrir cette note." with a "Réessayer" secondary button when storage fails. The close button returns to the previous screen, or to the journal when the note was opened with no screen under it.

## Settings

A tab screen, scrolling, with 24 points between blocks: the "Réglages" screen title with the [mark](#mark), 46 points wide, at the other end of its line, then three groups of rows. The mark is decoration here. Each row holds an icon in the text color, its label (row style), its value (detail style, secondary text) on the right when it has one, and a chevron. A value that flust does not know, such as a setting that cannot be read, is left out.

1. Without a label: "Raisons et plans" (signpost), with the number of plans ("2 plans"); "Personne de confiance" (a person), with "Ajoutée" when there is one, never the name; "Rappels" (bell), with the check-in time ("21 h"), else nothing when another reminder is on, else "Désactivés", reading as off while notifications are not allowed; "Langue" (globe), with "Langue de l'appareil", "Français", "English", "Español" or "Deutsch"; "Apparence" (sun and moon), with "Sombre", "Clair" or "Comme le téléphone".
2. "Confidentialité" (section label): "Filtre" (shield, with a check when the filter is on), with "Activé", "Désactivé" or "Inactif", or nothing while the state is not known; on the iPhone, "Apps bloquées" (barred circle), with the number of choices, "Aucune", "Inactif" or "À vérifier"; "Verrouillage" (lock), with the method ("Face ID", "Empreinte", "Code"), "Désactivé", or "En pause" when the phone has no screen lock; "Mode discret" (app window), with "Activé" or "Désactivé"; "Tes données" (box), which opens [the data screen](#data).
3. "Ressources" (section label): "Besoin d'aide ?" (heart and two hands), which opens the help screen, and "À propos" (info).

At the end, a centered line in detail style, in secondary text: "flust 1.0.0", with the version from the app config.

### Language and appearance

Two screens built alike, pushed over the tabs: the back button, the title ("Langue", "Apparence"), then the choices as [radio rows](#controls).

A tap applies the choice at once, once it is stored, and the screen stays open. When it cannot be stored, the choice in force stays checked and a line says so. Each language is named in itself. The appearances are "Sombre", the default, "Clair", then "Comme le téléphone". The device language is the first of the languages.

### Data

"Tes données" groups what copies the data and what erases it. Scrolling, with 24 points between blocks: rows with a line under their label (detail style, secondary text): "Sauvegarde", "Restaurer une sauvegarde", "Vérifier une sauvegarde" and "Exporter tes données". A line in secondary text says that a change of phone takes a backup and its passphrase. "Tout effacer" follows, alone in its group, in red. Each row opens its own screen.

## Filter

A screen pushed over the tabs, on both platforms: the back button and "Filtre" title, then, scrolling, with 24 points between blocks. The filter has the violet accent in its flower and its switch, only while it is on, and never green, which is the color of the first circle.

1. The state, without a card: the sentence (heading style) and, at its right, a flower of seven petals, 112 points wide, around a shield. While the filter is on, the petals are filled with violet lines and the shield has a check. In every other state, only the outline of the petals shows and the shield is plain. With large text, a small shield before the sentence takes the place of the flower. The sentences are "Le filtre est actif.", "Le filtre est désactivé." and "Le filtre ne protège pas.". When inactive, the reason and what to do follow (paragraph, secondary text), then a secondary button, such as "Réactiver le filtre" or "Ouvrir les réglages", except for lists that cannot be read. When no resolver answers, the sentence is "Le filtre ne reçoit pas de réponse.", with what to do and "Ouvrir les réglages", or, on a phone without a network, "Pas de réseau." over "Le filtre reprend dès que la connexion revient.", without a button. When Android refuses the connections outside the VPN, it is "Android coupe Internet sur ce téléphone.", with the switch to turn off and "Ouvrir les réglages". When flust cannot read the filter's settings, the button is "Activer le filtre", and both switches show off, with Strict YouTube disabled.
2. Two switch rows: "Filtre" and "YouTube strict", with "Cache encore plus de vidéos que le filtre seul." under it. Strict YouTube is disabled while the filter is off or a request waits, and the filter switch while a request to turn it off waits.
3. A line or two under the switches, without a label (paragraph, secondary text): what the filter blocks and, while it is on, "Si tu veux désactiver le filtre, tu attends 20 minutes, puis tu as 10 minutes pour confirmer." On the iPhone, what can still get through is said there too.
4. Rows between lines. The first, "En savoir plus", opens under itself (15/400, secondary text) and is closed each time the screen opens. On Android, it holds that search results are filtered too, that another profile is not filtered, what to do when Chrome loads nothing, which resolvers are asked for the other sites, and what each of them keeps. On the iPhone, it holds that the filter can be removed in Settings, that flust sends nothing, and how the setting that keeps apps is turned off. Then, on Android, "VPN permanent", with its state when it is known, "Ne pas mettre flust en pause" when Android would pause it, and "Licences des listes". The first two open the settings of Android, and have an arrow to the upper right. Until always-on is on, a line under them says what to tap for it, and another to leave "Bloquer les connexions sans VPN" off.

### A request to weaken it

While a request waits, the title says what stays on, "Le filtre reste actif" or "YouTube strict reste actif", with "Ça laisse à l'envie le temps de passer." under it. The countdown takes the place of the state: "Tu pourras confirmer dans" (paragraph, secondary text, centered) over the time left, "18 min 42 s", with smaller units in secondary text. The numbers do not follow the text size, and always fit on one line. Screen readers get the sentence with the time in whole minutes, then "moins d'une minute" for the last one, and skip the numbers. They hear what was asked as the request starts, and the state of the filter if it changes meanwhile.

After the wait, the line under the title is "Si tu ne confirmes pas, rien ne change." and the countdown reads "Tu peux confirmer pendant encore". "Annuler la demande" (primary) stays at the bottom of the screen the whole time. "Confirmer" (secondary) comes over it once the wait is over, so that a tap at that second still cancels.

The title says that something stays on only while it reads as on. Otherwise it stays "Filtre", and the state comes first, with its reason and its button, over the countdown. The line over the countdown is then "Tu as demandé à désactiver le filtre." or "Tu as demandé à désactiver YouTube strict.", since the title does not say it.

### Its sheets

Turning the filter on opens a sheet first when Android's consent is missing: "Avant d'activer le filtre", the disclosure, then "Plus tard" (primary) and "Accepter et activer" (text button). Confirming a request opens a sheet, "Désactiver le filtre ?" or "Désactiver YouTube strict ?", with "Ne rien changer" (primary) and "Désactiver" (text button). Nothing on the screen is red: none of it destroys anything.

### On the iPhone

A filter that is on reads "Le filtre est activé.". The state can also read "flust n'arrive pas à vérifier que le filtre protège.", with the shield without its check, whether the filter's setting is still there and "Vérifier l'accès" (secondary). The switch then stays on, the settings row says "À vérifier" and the chip on home "Filtre à vérifier". The state can also read "Vérification du filtre." just after a launch, with the switch disabled, or "flust ne sait pas si le filtre est actif." with "Réessayer" (secondary), which shows "Vérification du filtre." again while it reads. After a confirmed turning off, the state can read "flust n'arrive pas à vérifier que le filtre est désactivé." with the shield without its check and "Vérifier l'accès" (secondary), with the switch off, "À vérifier" in the settings and no chip on home. The same sentence shows under the state instead when Screen Time does not answer, never in both places. Under "Le filtre est désactivé.", "Il peut revenir si tu redonnes à flust l'accès à Temps d'écran." shows only when the filter was turned off without the access and is still in Screen Time. The switch row "Filtre" has one other under it, "Empêcher de supprimer des apps" ([below](#kept-apps)). The lines under the switch are the notice of [0057](../decisions/0057-ios-content-filter.md#what-the-person-is-told), what flust sends, what is not covered and how the filter can be removed. The last row is the one of the licenses, alone. Turning the filter on always opens the sheet, with the notice and the dialog that follows, then "Plus tard" (primary) and "Activer" (text button). The system's dialog shows once the sheet is gone. VoiceOver reads each change of the state, of the request and of the message under it, since iOS has no live region. It does not read what was already there when the screen opened.

### Kept apps

On the iPhone, a second switch row under "Filtre": "Empêcher de supprimer des apps", with "Ça vaut pour toutes les apps, flust aussi." under it ([0077](../decisions/0077-keep-apps-on-iphone.md)). The flower, the title and the bottom of the screen speak of the filter only. What this setting has to say is in its row, under the switch, with 16 points between blocks:

- when something is wrong, a sentence (paragraph, secondary text) such as "Ce réglage ne marche peut-être plus.", why, and a secondary button such as "Réactiver" or "Vérifier l'accès",
- while a request waits, "Tu as demandé à pouvoir supprimer des apps à nouveau.", the countdown of the filter's request, and "Annuler la demande" (primary). After the wait, "Si tu ne confirmes pas, rien ne change." and "Confirmer" (secondary) under it, so that the first button does not move,
- what failed (body).

When the iPhone still holds the setting after a confirmed request, the switch stays on, over "flust n'a pas pu désactiver ce réglage. Il reste activé. Réessaie." and "Réessayer" (secondary). While a filter turned off without the access is still in Screen Time, the row also says "Le filtre peut revenir si tu redonnes à flust l'accès à Temps d'écran.".

The sheet asks "Ne plus empêcher de supprimer des apps ?", with "Ne rien changer" (primary) and "Désactiver" (text button). When the filter waits too, its own countdown stays at the top and its buttons at the bottom.

## Blocked apps

On the iPhone only, a screen pushed over the tabs, built like the filter's: the back button and "Apps bloquées" title, then, scrolling, with 24 points between blocks:

1. The state (heading style) and the flower of the filter around a barred circle, violet only while something is blocked: "Le blocage est activé.", "Rien n'est bloqué." or "Le blocage ne marche pas.". While it is on, the numbers follow (body), such as "2 apps, 1 catégorie", then "flust sait combien, mais pas lesquels. Apple ne lui donne pas les noms.". Otherwise the reason, and a secondary button such as "Redonner l'accès" or "Choisir à nouveau". When only a part was chosen after the access was removed, "Une partie du blocage ne marche peut-être plus.", with the reason and no button.
2. Rows between lines: "Choisir quoi bloquer", or "Modifier ton choix", which opens Apple's picker, then "Tout débloquer". When what was blocked is gone from Screen Time, "Ne plus rien bloquer" takes its place.
3. Two lines without a label (paragraph, secondary text): what can be chosen, and the wait. Then the row "En savoir plus", as on the screen of the filter, over the rest: that a site is apart from its app, that everything can be removed in Settings, that a backup does not keep the choice, and that the iPhone may ask for the access.

A request to unblock looks like [the one of the filter](#a-request-to-weaken-it), under the title "Le blocage reste actif", with what was asked over the countdown, such as "Demande en cours pour débloquer 1 app.". The picker can still be opened meanwhile. The sheet asks "Débloquer 1 app ?" or "Tout débloquer ?", with "Ne rien changer" (primary) and "Débloquer" (text button).

Apple's picker opens as a sheet with the title "À bloquer", "Annuler" and "Terminé". It cannot be swiped away, so that no choice is lost without a word.

## Reasons and plans

A screen pushed over the tabs: the back button, then, scrolling, the "Raisons et plans" screen title over "flust te les montrera quand l'envie arrive." (body, secondary text), and three sections, 32 points apart, each under a section label:

1. "Pourquoi tu arrêtes": one row per reason with a chevron, then "Ajouter une raison" with a plus.
2. "Tes plans": one row per plan with a chevron: the condition, "Si une envie arrive" (row style), over the action (detail, secondary text). Screen readers read the full plan sentence ("Si une envie arrive, alors je sors le téléphone de la chambre").
3. "Tes moments à risque": the chips of the onboarding, saved as they are toggled.

At the bottom, always in view, "Ajouter un plan" (primary).

If reading them again fails while they are on screen, they stay, under the [notice of old data](#data-that-may-be-old) "Tes raisons et tes plans ne sont peut-être pas à jour.", between the back button and the scroll. The screens of a reason and of a plan do not show it: it would move the field under the finger of someone who is writing, and nothing of what they write comes from that read.

Adding beyond 10 reasons or 5 plans shows a calm line instead of opening the editor: under the list of the reasons, or over the button of the plans.

A reason or a plan opens its own screen: the back button, then the title ("Nouvelle raison", "Ta raison", "Nouveau plan", "Ton plan"). A reason is chosen in a list of the presets not already used, with "Écrire une autre raison" as the last choice. A plan uses the plan editor of the onboarding; a new one starts from the first moment and action pair no plan holds yet. At the bottom, "Enregistrer" (primary), then "Retirer cette raison" or "Supprimer ce plan" (red text button), which asks for confirmation in a sheet with a red confirm button. The only plan cannot be deleted; a line in secondary text says why instead. Leaving with unsaved changes asks first, like the note screen. While the person writes at the end of their own reason or action, the last line stays above the keyboard.

The plan editor shows "Si" (section label) over an outlined field with the moment and a chevron, which opens the sheet of moments, worded in the condition form of the plan sentence so "Si" reads on; "Alors", in the same style, over the list of actions, with "Écrire le mien" as the last choice; then the whole plan sentence (20/600), as the urge screen will show it.

## Trusted person

A screen pushed over the tabs or over the help, with the frame of a reason: the back button, the title "Ta personne de confiance", then, scrolling:

1. What the person is for, and that they can be written to or called from flust (body, secondary text).
2. "Son prénom" and "Son numéro", two fields under their labels, the second with the phone keypad. No suggestion and no autofill.
3. "Ton message", a field with the text of flust already in it, over "flust prépare le message, et c'est toi qui l'envoies." (secondary text).
4. What stays encrypted and what does not, once (secondary text).

When something is stored that flust cannot read, the fields are empty and a line in text color comes first: "flust n'arrive plus à lire ce qui était gardé ici. Tu peux le retirer, ou remplir à nouveau les champs."

At the bottom, "Enregistrer" (primary), enabled once something has changed and both the name and the number are filled, then "Retirer cette personne" (red text button), which asks first in a sheet. A line over them, announced, says what is wrong with a field, and the keyboard closes to leave it room. The field keeps what was typed.

## About

A screen pushed over the tabs. Under the back button, scrolling, with 24 points between blocks:

1. Centered, the [mark](#mark), 62 points wide, with "flust" beside it (brand stacked style), then "Version 1.0.0" and "Par fnyx-group" (16/400, secondary text). The mark and the name are the title of the screen.
2. What flust is (paragraph, secondary text).
3. Rows: "Site web", "Code source", "Association", "Support" and "Politique de confidentialité", each with an arrow to the upper right instead of a chevron. In Spanish and in German, the label of the policy says that it opens in English. Then "Licences", which opens the licenses of the filter's lists and of the app's libraries, and "Rapport d'erreurs", which opens the error report.
4. Under section labels: "Tes données", what flust does not do and where the data stays, with a line about the filter on Android, and "fnyx-group", the association (15/400, line height 22).
5. The license (detail, secondary text).

The Licenses screen shows the back button and "Licences" title, then a segmented control: "Bibliothèques de l'app", the libraries that platform's app ships, and "Listes du filtre", the sources of the filter's lists that it ships. The lists show first. Each row, with a line under it, has a file icon, the name (row style), its version and license or the license alone, such as "ShadowWhisperer" over "Unlicense" (detail style, secondary text), and a plus that shows the license text under it (caption, secondary text), selectable, and becomes a minus that hides it. With large text, the name takes the whole line, without the icon, and the plus goes beside the license.

The links open outside flust, in the browser or the app that handles the address, and screen readers announce them as links, with the address in their hint. When none can open one, a line in text color (15/400, line height 22) under its row gives the address, as on the help screen, and is announced.

## Error report

A screen pushed over the others: the back button and "Rapport d'erreurs" title, then, scrolling, with 24 points between blocks: "Rien de ce que tu écris n'apparaît ici." (paragraph, secondary text). With entries, a card in the colors of the dark theme, in every theme (surface color, radius 22, padding 20): the exact text that would be shared (15/400, line height 22, secondary text), selectable. Without any, "Aucune erreur enregistrée." (row style). With entries, two buttons stay at the bottom of the screen, since the report can be long. "Partager ce rapport" (primary) opens the system share sheet with that same text, and "Effacer le rapport" (red text button) asks first in a confirmation sheet. A line in text color above them says when the share sheet cannot open, and that the text can be selected and copied, or when the report could not be cleared.

## Error screens

A screen that fails to render is replaced by a message screen, built like the storage messages: the mark of flust, 34 points, at the top, the title (screen title), one sentence saying that the error did not touch the data (16/400, secondary text), then "Réessayer" (primary) and "Retour à l'accueil" (text button). Home and the onboarding offer only "Réessayer". When the whole app fails, the root message has its own title and only "Réessayer". No red, no animation, no data.

The message screens of a failure, of storage that does not open and of safe mode have "Besoin d'aide ?", a [tag](#controls) with a phone, across from the mark. It opens the [help](#help) in the place of the screen. Above a text scale of 1.3 the mark goes away and the tag stays. It is at the top, away from the buttons that try again or erase, which keep their places. A screen that only tells something, such as a backup that is saved, a link to nothing or the filter left on, does not have it.

A message screen has no drawing. While flust erases or restores, the screen has the mark, 62 points wide, over its title, centered.

A link to a screen that does not exist opens "Cet écran n'existe pas": "Rien n'a été ouvert ni modifié." and "Retour à l'accueil" (primary).

## Safe mode

After two launches in a row that stopped before the first screen, a message screen: "Mode de secours", what happened and that flust does not open the data there, then what can be done (16/400, secondary text). Under them, two rows, "Voir le rapport d'erreurs", with a line that says that the phone's unlock is asked first, and "Tout effacer" (danger color). At the bottom, always in view: "Réessayer" (primary). The report first asks for the phone's own authentication, unless the phone has no screen lock, then opens the error report screen, its back button returning to safe mode. If the phone does not confirm, a line in text color above the buttons says the report stays closed. "Tout effacer" opens the erase screen and its confirmation sheet, as from the settings.

At a launch, the message screens for an erase that did not finish, and for one that could not be looked for, also offer "Ouvrir le mode de secours" (text button), under "Réessayer" (primary). Safe mode then says which of the two happened, and that some data may still be here or that the data was not opened. It never says that the data was not changed. An erase that fails in safe mode leads to the first of these screens.

When storage cannot be opened, a message screen, "Impossible d'ouvrir tes données pour l'instant", gives the reason and offers "Réessayer" (primary) alone. If the phone's secure storage or flust's files still cannot be reached after "Réessayer", "Ouvrir le mode de secours" (text button) shows under it. Its place is kept empty from the first failure, so that "Réessayer" does not move when it shows. The reason is then "Le stockage sécurisé n'est pas disponible. Redémarre le téléphone, puis réessaie.", or "flust n'a toujours pas pu accéder à son stockage. Vérifie qu'il reste de la place, redémarre le téléphone, puis réessaie.", and screen readers read it. Safe mode says "flust n'a pas pu ouvrir son stockage, même en réessayant.", then "Tes données sont peut-être encore là. Redémarre le téléphone avant de choisir d'effacer.".

When the data cannot be decrypted, the screen, "flust ne peut pas lire tes données", gives the reason, then a caution card says "Effacer, c'est définitif." (15/600) over "Tu pourras retrouver seulement ce qui est dans une sauvegarde." (hint). When only the dates of the journey fail, its title is "Les dates de ton parcours ne collent pas", and the card starts with "Tout ce que contient flust sera supprimé, ton journal compris.". The confirmation says it again, "Tout ce que contient flust sera supprimé. C'est définitif. Tu pourras retrouver seulement ce qui est dans une sauvegarde.", then what becomes of the filter, in the words of [Erase everything](#erase-everything). At the bottom, "Réessayer" (primary), then "Effacer et recommencer" (red text button).

After an erase, the title of that screen is "Tes données ont été effacées", it never asks to unlock the phone, and safe mode leaves out its second sentence. If the new storage is there but does not open, the screen that offers "Effacer et recommencer" has the same title, then "flust n'a pas pu préparer son nouveau stockage. Rien n'y a été enregistré.".

The text of every message screen scrolls when it does not fit above the buttons, which stay at the bottom. A thin line then marks where the text is cut, with a chevron under it, in the gap above the buttons, until the end of the text shows. Above a text scale of 1.3, the mark leaves its room to the text. The confirmation of "Effacer et recommencer" has "Annuler" (primary) first and "Tout effacer" (red text) under it, as the confirmation sheets. Under them, the place of "Effacer et recommencer" stays empty, so that taps that go on there never erase, at any speed and text size. "Réessayer" and "Tout effacer" in safe mode, and both steps that erase data that cannot be decrypted, do nothing within a second of showing or of an earlier tap: they can come where the button just tapped was.

## Help

A screen pushed over the others: the back button, with the country at the other end of its line, and "Besoin d'aide ?" title, then, scrolling, with 24 points between blocks:

1. "Tu peux en parler, même si tu ne sais pas quoi dire." (16/400, line height 24, secondary text).
2. The country, a tag with a globe in the header, opens the option sheet of countries, which has the colors of the app. Screen readers read "Pays, France". It opens on the device region.
3. "Quelqu'un à qui parler" (section label) over the listening lines, then "Urgences" (section label, red) over the emergency numbers. Each row holds the number on the left (24/500, tabular figures, text color), then the service name (row style) and its detail (detail style, secondary text), and on the right a round button of 52 points filled with green, with a phone, or a message bubble for a text-only service such as the 114. A number longer than a short code, such as 0800 32 123, goes above the name. Above a text scale of 1.3, or as soon as the longest word of the name would break beside the button, the number goes above the name with the button at the end of its line, and the name has the whole width. A number wider than its line wraps between two groups, never inside one. The whole row is one button that opens the phone app, or the messages app. A service that also takes text messages has a second, short row under it, "Ou par SMS au 988" (row style, secondary text). A number with a star, such as *4141 in Chile, is dialed by hand: its row has no round button and is a text, not a button, whose detail says to dial it. Screen readers read each row as its action, the number digit by digit, the service and its detail: "Appeler le 3 1 1 4, Prévention du suicide. Numéro national, gratuit, 24 h/24 et 7 j/7", and a row without a button without "Appeler", its star as a word: "étoile 4 1 4 1, Prévention du suicide". "Quelqu'un à qui parler" is left out when the country has no listening line.
4. "Autres pays" (15/400, secondary text) over the "Trouver une ligne d'écoute" secondary button, a link to findahelpline.com, shown for every country.
5. If the phone, the messages or the link cannot open, a line in text color (15/400, line height 22) under the row or the button that was tapped gives the number or the address to use by hand. Screen readers hear it at once.
6. "Numéros vérifiés en novembre 2026" (body, secondary text), the month of the oldest check of the list shown.

Inside flust, someone with a [trusted person](#trusted-person) finds them between the listening lines and "Urgences", or after "Urgences" when the country has no listening line: "Ta personne de confiance" (section label) over one row, "Écrire à Léa" (row style) with "Ton message est prêt. C'est toi qui l'envoies." (detail style, secondary text) and the green round button with a message bubble, then a second, short row, "Ou appeler Léa" (row style, secondary text). The button stays beside the texts at any text size. When nothing opens, the line of point 5 gives the number. Someone who has added nobody has "Ajouter une personne de confiance" (text button) at the very end instead.

On the lock screen and the screens of a failure, the same screen shows in the place of the other one, without a slide, and its back button returns there. If it cannot be drawn, what shows has "Besoin d'aide ?", one secondary button for each number, "3114, Prévention du suicide", or a text with its detail for a number to dial by hand, and "Retour" (text button).

Red marks the emergency numbers only. Nothing on the screen promises confidentiality beyond what each service states.

## Backup

A screen pushed over the tabs, on Android and iOS. The back button stays at the top. Under it, scrolling above the keyboard with 24 points between blocks, so that a field has room at any text size:

1. The title, "Sauvegarde", and "Une copie chiffrée, pour tout retrouver sur un autre téléphone." (paragraph, secondary text).
2. A warning on the caution surface, with a key: "Garde bien ta phrase de passe." (15/600) over "Sans elle, personne ne peut ouvrir la sauvegarde." (hint).
3. Two fields, "Phrase de passe" and "Confirme la phrase de passe", each under its label, hidden as dots. The keyboard's key moves from the first to the second. They take no suggestion and no autofill. Each ends with a crossed out eye, a button of 48 points named "Afficher la phrase", which shows both fields in clear and becomes an open eye, "Masquer la phrase". On iOS the fields stay hidden as dots, so that only the system keyboard types in them, and each passphrase shows under its field instead, in body large and text color, aligned with the text of the field, wrapping when long, and not selectable.
4. A line in secondary body text, "Au moins 12 caractères, par exemple quelques mots faciles à retenir.", which reads "Encore 3 caractères." while the passphrase is too short, and "Les deux phrases ne sont pas identiques." under it once the confirmation is as long as the passphrase and differs.

At the bottom, over the keyboard, "Enregistrer la sauvegarde" (primary), enabled once the passphrase has 12 characters and matches, and "Annuler" (text button). When the app lock is on, the phone asks to unlock first. Once the data is encrypted, the system's "save as" dialog opens with the name `flust-2026-12-12.flustbackup`, or on iOS the system's export dialog, which offers to save the file under that name. From the button until the end, the button reads "Sauvegarde en cours", both buttons and the back button are disabled, and the system's back waits. A line above the buttons, announced when it appears, reads "Aucune sauvegarde n'a été faite." when the phone's check did not pass, "Le chiffrement n'a pas marché. Ferme d'autres apps pour libérer de la mémoire, puis réessaie." when the encryption failed, "La sauvegarde n'a pas été enregistrée. Réessaie, ou choisis un autre dossier." when reading or writing failed, and, on iOS, "flust n'a pas pu vérifier ta sauvegarde. Un nouveau fichier est peut-être dans le dossier choisi, mais il risque de ne pas s'ouvrir. Réessaie, ou choisis un autre dossier." when the saved file could not be read back as written. Closing the dialog brings the screen back as it was, with no line.

Above a text scale of 1.3, that line ends the scrolling content, which scrolls to it, in the place of the footer, where it would push the buttons out of a small screen. It stays in view when the keyboard comes back after a system dialog, until the person writes, touches a field or scrolls. While the keyboard is open, "Annuler" goes away too: the back button does the same. It is so on the restore screen and the one that checks a backup, and the line on the export screen. These screens and the one of the erase show the sign of a message screen, a thin line and a chevron, while their text goes on under the buttons.

Once saved, a message screen: "Sauvegarde enregistrée" (screen title), "Le fichier flust-2026-12-12.flustbackup est dans le dossier choisi." with the name the system gave it, or "La sauvegarde est dans le dossier choisi." when the provider of the folder does not show it, and "Terminé" (primary), under the mark. "Terminé" goes back to the screen under it.

## Erase everything

A screen pushed over the tabs: the back button and "Tout effacer" title, then, scrolling, with 24 points between blocks:

1. "Tout ce que contient flust sera supprimé de ce téléphone." (paragraph, secondary text), then, on Android, "Le filtre et l'icône de l'app restent comme ils sont." in the same style.
2. A warning on the danger surface, with a warning triangle: "C'est définitif." (15/600) over "Tu pourras retrouver seulement ce qui est dans une sauvegarde." (hint).
3. A line in secondary text: "Si c'est à cause d'un écart, tu peux tout garder, tes jours propres aussi."

Nothing here has the violet of what goes well.

At the bottom, "Effacer tes données" (red button) and "Annuler" (text button), which goes back. The red button opens a sheet, "Effacer définitivement ?", which says "Tout ce que contient flust sera supprimé. C'est définitif.", with "Annuler" (primary) and "Tout effacer" (red text button). While erasing, and until the app has opened again, a screen shows "Effacement en cours" (screen title). Once erased, the onboarding welcome screen appears and, once it shows, screen readers hear "Tes données ont été effacées." If erasing fails, a message screen offers to try again, which erases again.

On the iPhone, the line after the first one is "Si le filtre, le blocage d'apps ou le réglage qui empêche d'en supprimer est actif, il est désactivé aussi.", and the sheet adds it to what it says. When only the filter, the blocked apps or that setting are left, a message screen, "Tes données ont été effacées", says that flust could not remove everything from Screen Time, that one of them may still be on, how to remove them in Settings, and that flust can turn them off after the wait. Its title is that announcement, so the welcome screen after it makes none. It scrolls at large text sizes. "Réessayer" (primary) and "Continuer" (text button) stay at the bottom.

## Restore

A screen pushed over the welcome screen or the tabs, on Android and iOS. The back button stays at the top. Under it, scrolling above the keyboard, with 24 points between blocks:

1. The title, "Restaurer une sauvegarde".
2. Once a file is chosen, two rows between lines, "Fichier choisi" and "Choisir un autre fichier", then the field "Phrase de passe", with the same button at its end as on the backup screen. flust does not know the name of the file, so the row does not give one.
3. From the settings only, a warning on the danger surface, with a warning triangle and "La sauvegarde remplace tout ce que contient flust." (15/600).

At the bottom, "Choisir le fichier" (primary), which opens the system's "open" dialog, after the phone's check when the app lock is on and a journey exists. Once a file is chosen, it becomes "Restaurer", red from the settings, primary from the welcome screen, enabled once the field is not empty. From the settings, it opens a sheet, "Remplacer tes données ?", which says "Ton parcours, ton journal et le reste de tes données seront perdus.", with "Annuler" (primary) and "Remplacer" (red text button). "Annuler" (text button) goes back. While the file is read or restored, the button reads "Lecture du fichier" or "Restauration en cours", the buttons that choose a file, restore, cancel or go back are disabled, and the system's back waits. A line above the buttons, announced when it appears, says why a restore did not happen, and that nothing was changed. Once the data is checked, a screen shows "Restauration en cours" (screen title) until the app opens again on home.

## Check a backup

A screen pushed over the tabs, on Android and iOS, built as the [restore](#restore) one, with nothing red and no sheet, since nothing can be lost:

1. The title, "Vérifier une sauvegarde", and "Pour savoir si flust peut la restaurer, sans rien changer à tes données." (paragraph, secondary text).
2. Once a file is chosen, the same two rows and the same field as to restore.

At the bottom, "Choisir le fichier" (primary), after the phone's check when the app lock is on, then "Vérifier" (primary), enabled once the field is not empty, and "Annuler" (text button). While the backup is checked, the button reads "Vérification en cours", and every way out waits as on the restore screen. A line above the buttons, announced when it appears, says why the check did not pass, in the words of the restore but for the ones that say that nothing was changed: "Aucune sauvegarde n'a été vérifiée." when the phone's check did not pass, "La phrase de passe ne correspond pas, ou le fichier est abîmé.", "La sauvegarde s'ouvre, mais flust ne peut pas la restaurer." and "La vérification n'a pas marché. Réessaie."

Once checked, a message screen: "Sauvegarde vérifiée" (screen title), "Elle s'ouvre avec ta phrase de passe, et flust peut la restaurer.", then "Elle date du samedi 12 décembre 2026.", left out when the backup holds no date, and "Terminé" (primary), which goes back to "Tes données".

## Export

A screen pushed over the tabs, on Android and iOS: the back button and "Exporter tes données" title, then, scrolling, with 24 points between blocks:

1. "Un fichier lisible partout, mais que flust ne peut pas restaurer." (paragraph, secondary text).
2. A warning on the caution surface, with an open lock: "Ce fichier n'est pas chiffré." (15/600) over "Toute personne qui l'ouvre peut le lire. Le dossier choisi peut se synchroniser en ligne, et flust ne pourra plus l'effacer." (hint). Amber, as for the backup's warning: the export loses nothing, but leaves flust's protection.
3. "Ce qu'il contient" (section label, a header for screen readers), 12 points over three rows of text between lines: "Parcours, envies et écarts", "Journal et bilans" and "Raisons, plans et moments à risque".
4. A row, "Pour changer de téléphone", with "Fais plutôt une sauvegarde." under it, which opens the backup screen.

At the bottom, "Exporter" (primary) and "Annuler" (text button). "Exporter" opens a sheet, "Exporter sans chiffrement ?", which says "Le fichier n'est pas chiffré, et peut se synchroniser en ligne.", since large text on a small screen pushes most of the card out of view, with "Annuler" (primary) and "Exporter" (text button). Then the phone asks to unlock when the app lock is on, and the system's "save as" dialog opens with the name `flust-export-2026-12-13.json`. Until the end, the button reads "Export en cours", both buttons and the back button are disabled, and the system's back waits. A line above the buttons, announced when it appears, reads "Rien n'a été exporté." when the phone's check did not pass, "flust n'a pas pu lire tes données. Rien n'a été écrit. Réessaie." when reading failed, and "L'export n'a pas été enregistré, et aucun fichier n'a été gardé. Réessaie, ou choisis un autre dossier." when writing failed. Closing the dialog brings the screen back as it was, with no line.

Once saved, a message screen: "Export enregistré" (screen title), "Le fichier flust-export-2026-12-13.json est dans le dossier choisi." with the name the system gave it, or "L'export est dans le dossier choisi." when the provider of the folder does not show it, "Il n'est pas protégé. Supprime-le quand tu n'en as plus besoin.", and "Terminé" (primary), which goes back to the screen under it, under the mark.

## Reminders

A screen pushed over the tabs: the back button and "Rappels" title, then, scrolling, with 24 points between blocks:

1. Three switch rows, or four: "Bilan du soir", "Moments à risque", over "Le soir ou le week-end, selon ceux que tu as choisis." (detail style, secondary text), "Heures plus dures", over "Le dimanche, d'après tes statistiques." or "Avant les heures les plus dures, d'après tes statistiques." for any day, only once a reminder suggested by the statistics was accepted, and "Nouveaux rangs". A switch row is one element for screen readers. The check-in, and the harder hours in the same way, shows its time as a chip (surface color, radius 12, reminder time style) between the text and the switch when it is on, such as "21 h", which screen readers read with the name of its row, "Bilan du soir, heure du rappel, 21 h". The chip opens a sheet built like the confirmation sheet, the same on Android and iOS: the reminder's name as title, the time wheels, then "Enregistrer" (primary) and "Annuler" (text button).

   - Two wheels, hours and minutes, in five minute steps. With a 12 hour clock on the device, hours run 12, 1 to 11, with a third wheel for the period, in the language's own words ("AM", "PM"); otherwise 00 to 23.
   - Each wheel shows five rows, 44 points high, and snaps to one with momentum. The middle row sits in a band (surface color, radius 12); the selected row is in the text color, the rows next to it in secondary text, and the outer rows in the muted color, each at 4.5:1 or more.
   - Numbers use tabular figures: the selected row 28/500 in the text color, the others 19/400 in secondary text.
   - A time that is not on the wheels, such as 21 h 07, shows as the nearest five minutes and is kept as it is until a wheel moves.
   - For screen readers, each wheel is one adjustable element ("Heures", "Minutes", "Matin ou après-midi"), moved row by row, with its row as value. With Reduce Motion, the wheels move without animation.

2. Without "Le soir au lit" or "Le week-end" among the risk moments, "Moments à risque" is disabled and a line in secondary body text says which to add and where, "Ajoute d'abord "Le soir au lit" ou "Le week-end" à tes moments à risque, dans Raisons et plans.", or that the reasons and plans cannot be read when they could not
3. When notifications were refused or turned off, and not before the phone has ever asked: a row, "Les notifications de flust sont bloquées.", and "Ouvrir les réglages" (secondary button, arrow to the upper right).
4. What a notification looks like: a card on the surface color (radius 22, padding 20) with the mark, 26 points wide, "flust" (17/600) and "Aperçu" (detail, secondary text) on one line, over "Comment s'est passée ta journée ?" (16/400).

When the reminders cannot be read, a line, "Impossible d'ouvrir tes rappels.", announced, and "Réessayer" (secondary button) take the place of all of it.

## Lock

The lock screen is on the violet of the mark in both themes, edge to edge, with text close to black, a black button and dark icons in the system bars. It shows the black symbol of the mark without its square, in a box of 112 points, with "flust" (58/700) under it, then "Verrouillé" in the text color. That box is under the top padding of the screens, 60 points or the height of the status bar when it is higher, and 3.5 percent of the height of the screen, a share left out above a text scale of 1.3. The symbol itself then starts 101 points from the top on a screen 844 points high, 12 percent of it, and 91 on one 568 points high, 16 percent. Under them, a [wave](#line-drawings) goes from one edge of the screen to the other, in the height that is left, up to 280 points. It gets lower before anything scrolls, and goes away under 96 points. At the bottom, "Déverrouiller" (primary) and "Entrer le code" (text button) when biometrics are enrolled; "Entrer le code" alone, as primary, otherwise. Under them, "Besoin d'aide ?" (text button) opens the [help](#help). While a wait runs, a line above the buttons reads "Réessaie dans 30 s." and the buttons that unlock are disabled, not the help. While the phone is asked, they all are. Above a text scale of 1.3, the buttons scroll with the rest, since they can be taller than a small phone: they are at the bottom when everything fits, and otherwise the line and the chevron of the [message screens](#safe-mode) show until the end is in view.

When the app leaves the foreground, a cover hides its content until it comes back. It has the same violet, the same lockup and the same wave at the same place, still, without "Verrouillé" nor buttons. It hides with its first drawing, and the wave comes with the next one. The help opened from the lock screen has the theme of the app.

The settings screen of the lock, "Verrouillage": the back button and title, then, scrolling, the "Verrouiller avec Face ID" switch row (the method named as the system names it, "Verrouiller flust" without one), over "Avec le code du téléphone en secours" for a face or a finger only, and, when on, "Redemander après" (section label) over the delays as [radio rows](#controls). Then notices in body text, and a line in detail style: "flust masque son contenu dans les apps récentes."

## Discreet mode

A screen pushed over the tabs: the back button and "Mode discret" title, then, scrolling, with 24 points between blocks:

1. A line in secondary text (paragraph): "Change l'icône et le nom de flust sur ton écran d'accueil et dans les apps récentes." On iOS, where only the icon can change: "Change l'icône de flust sur ton écran d'accueil."
2. Two choices side by side, on tiles of the surface color (radius 20), each with the 72 point icon as the home screen shows it, its name (row style), its subtitle (detail style, secondary text) and its mark, outlined: "flust", "Icône et nom d'origine", then "Carnet", "Icône et nom neutres". On iOS the subtitles read "Icône d'origine" and "Icône neutre, le nom reste flust". The chosen tile is on the accent surface with a 1.7 point outline in accent text. The current identity is checked when the screen opens. With large text, the choices are cards one under the other, with the icon at 44 points.
3. On Android, a line of text: "flust va se fermer. Rouvre-le avec sa nouvelle icône, qui peut mettre quelques secondes à apparaître." Right under it, 12 points below, "Appliquer" (primary), disabled while the checked choice is the current identity or a change runs. The button scrolls with that line, and both fit together on the smallest screen with the largest text: no one reaches the button without passing the warning.
4. "Ce qui reste visible" (section label) over a text: "Le nom flust en haut des notifications, parfois avec son icône. Tu le verras aussi dans les réglages du téléphone et sur le store." On iOS: "Le nom flust sous l'icône et en haut des notifications. Ton iPhone affiche aussi un message quand tu changes l'icône."

On Android the app closes as the change applies, so nothing follows it on the screen. When the change fails, a line in body text above the button, announced: "L'icône n'a pas changé. Réessaie."

Inside the app, nothing changes: the lock screen, the About page and every screen keep the flust brand.

The notebook icon is drawn for flust, from simple shapes, and looks like no existing app: a cream notebook with a darker spine, an elastic band and a label, on a neutral dark grey (#26282E), without the accent color. Its settings row has the outline of an app window.

## Notifications

Notifications are always neutral and never reveal what the app is about. They have no title: the app name and the text only. On Android, they use the symbol as their small icon, in the violet of the mark, and the lock screen shows only that flust sent something. In discreet mode, the small icon is the notebook's outline, in a neutral grey. On iOS, a hidden preview reads "Rappel".

## Voice and wording

- Sentences are calm, plain and non-judgmental. They state what happened and what the user can do, without blame, alarm or pressure. They are short: one idea per sentence, and no explanation the screen already makes.
- They sound like someone who speaks, not like a poster. No slogan or aphorism, no pair of two word sentences, no forced warmth, no list of three for its rhythm. Something is said once, as a full sentence.
- The title of a screen says what the row that opened it says: "Rappels", "Verrouillage", "Sauvegarde". A name made up for the occasion is one more thing to learn.
- French addresses the user with "tu", Spanish with "tú" and German with "du", in lower case. A text about what flust does speaks to the person too, "Tes résultats de recherche sont filtrés aussi", and does not read like a manual, "Active SafeSearch".
- A screen shows one or two sentences at most about how it works. What is good to know and not needed to use it goes behind "En savoir plus". What the person must know before a choice or a loss stays in sight, and so does the fact that some sites can still get through.
- No text assumes the user's gender, in any language. In French, use neutral nouns and phrasings instead of gendered adjectives and participles: "Le stress" rather than "Stressé", "La fatigue" rather than "Fatigué", "La solitude à la maison" rather than "Seul à la maison", "Retrouver l'estime de moi" rather than "Être fier de moi", "Être là pour mes proches" rather than "Être présent pour mes proches".
- No separator signs in text: no middle dot (U+00B7), no quotation marks such as guillemets (U+00AB, U+00BB) or curly quotes (U+201C, U+201D), no em or en dashes (U+2014, U+2013), and no colon or semicolon inside a sentence. Parts are joined with a comma or split into sentences, screen reader labels included: "Série en cours, 12 jours". A test checks every string of each language.
- French punctuation follows French typography: a narrow no-break space (U+202F) before "?" and "!", so the sign never wraps alone onto the next line. A test checks every French string.
- Times on a 24 hour clock are written the French way in French: "21 h", "21 h 14", with no-break spaces. A date and a time are joined with a comma: "Jeudi 13 novembre, 22 h 14". Other languages, and 12 hour clocks, use the platform's format.
- A lapse is "lapse" in English, "écart" in French, "tropiezo" in Spanish and "Ausrutscher" in German. The interface never says "relapse", "rechute", "recaída" or "Rückfall".

## Screens

The pictures are 390 points wide, at twice their size, and show each screen whole, even where a phone scrolls. They are in the dark theme, the default. Three are in the light theme, to compare. The welcome screen, the lock screen and a yearly seal are violet in both.

They are drawn from the screens of the app, run in its tests over a made-up journey of 23 days, whose styles a browser lays out with the app's fonts: a phone can break a line or draw a letter a little differently.

### Onboarding

![Onboarding, welcome](screens/onboarding-1.png)

![Onboarding, reasons](screens/onboarding-2.png)

![Onboarding, hard moments](screens/onboarding-3.png)

![Onboarding, plan](screens/onboarding-4.png)

![Onboarding, filter on Android](screens/onboarding-5.png)

![Onboarding, start](screens/onboarding-6.png)

The welcome screen is on the violet of the mark. It shows the brand lockup and the language pill at the top, then the black [loop](#line-drawings), the title, "Bienvenue", and the promise, "Pas de compte ni de pub. Ce que tu notes reste chiffré sur ton téléphone." At the bottom, always in view, "Commencer" (primary), then "Restaurer une sauvegarde" (text button), which opens the restore screen. The rest scrolls when it does not fit, and the pill wraps under the name when both no longer fit side by side.

The other steps have a header with the back button, a segment for each step, 26 by 4 points at most, and the step in figures, "2 / 5" (tag style). Screen readers read "Étape 2 sur 5". The button that moves on is always in view.

1. Reasons: one card per reason, with its name and the mark of a choice. Several can be chosen, so screen readers announce checkboxes. The field for a reason in the person's own words comes last.
2. Hard moments: the chips of the risk moments.
3. Plan: the plan editor.
4. Filter, where the filter exists. A still flower of seven petals around a shield, 112 points wide on the iPhone, which gives up what a screen lower than 844 points lacks, and goes away under 80 or above a text scale of 1.3. On Android it is 80 points wide at most, and goes away under 64, so that more of the disclosure shows before accepting. Then "Un filtre contre le porno", its subtitle, and "Ce que fait le filtre" (section label) over two rows between lines: SafeSearch, since the subtitle says what it blocks, and the disclosure in full (16/400, text color). A line under them says it can wait. The flower is outlined until the filter is on, as on the filter screen.
5. Start: the segmented control, right under the title. Screen readers call it "Point de départ". For a start in the past, two rows, "Début de la série" with the date and "Heure" with the time, each of which opens the calendar or the time steppers under itself, one at a time. Then "Protection" (section label) over a switch row for the lock and one for the evening check-in reminder ("Un rappel discret à 21 h"), both off. Under the lock, "Avec le code du téléphone en secours" for a face or a finger, nothing for a code alone, and "Ajoute un verrouillage d'écran au téléphone pour l'activer." on a phone without a lock.

At the bottom of the filter step on Android, "Accepter et activer" (primary), which opens Android's VPN dialog, and "Plus tard" (text button). Once on, the line reads "Le filtre est activé." and the primary button becomes "Continuer". On the iPhone, the same step reads "Le filtre pour adultes d'Apple", its rows hold the notice, what flust sends and the dialog that follows, and the primary button is "Activer", which opens the system's dialog.

### Home, first day

![Home, first day](screens/home-first-day.png)

### Home

![Home](screens/home.png)

![Home, light theme](screens/home-light.png)

### Emergency

![Emergency](screens/emergency.png)

### Lapse

![Lapse](screens/lapse.png)

### Help

![Help](screens/help.png)

### Check-in

![Check-in](screens/check-in.png)

### Journal

![Journal](screens/journal.png)

![Journal, light theme](screens/journal-light.png)

![Journal, without a note](screens/journal-empty.png)

### Note

![Note](screens/note.png)

### Journey

![Journey](screens/journey.png)

![Journey, light theme](screens/journey-light.png)

### Collection of the ranks

![Collection of the ranks](screens/ranks.png)

### Statistics

![Statistics](screens/statistics.png)

### Rank unlocked

![Rank unlocked](screens/rank-unlocked.png)

### Yearly seal

![Yearly seal](screens/seal.png)

### Settings

![Settings](screens/settings.png)

![Appearance](screens/appearance.png)

### Reasons and plans

![Reasons and plans](screens/reasons-and-plans.png)

![Reason](screens/reason.png)

![Plan](screens/plan.png)

### Reminders

![Reminders](screens/reminders.png)

### Filter

![Filter on, on Android](screens/filter.png)

![Filter, a request to turn it off](screens/filter-request.png)

### Lock

![Lock](screens/lock.png)

![Lock settings](screens/lock-settings.png)

### Discreet mode

![Discreet mode on Android](screens/discreet.png)

### Data

![Data](screens/data.png)

### Backup

![Backup](screens/backup.png)

### Restore

![Restore, once a file is chosen](screens/restore.png)

### Export

![Export](screens/export.png)

### Erase everything

![Erase everything](screens/erase.png)

### About

![About](screens/about.png)

### Error report

![Error report](screens/error-report.png)

### Error screen

![A screen that cannot be shown](screens/error.png)
