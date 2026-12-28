# 0065 Typography of the redesign

Supersedes [0007](0007-typography.md).

## Context

The redesign "Ondes" ([0064](0064-light-and-dark-themes.md)) has its own typefaces and a new scale, with titles of 42 points where they had 28. The owner approved the three families and their licenses. The rules of 0007 stay: fonts are free to bundle, and nothing is loaded from the network.

## Decision

- Inter Tight, weights 400, 500, 600 and 700, for the interface and the numbers. The mock-ups use a variable font, with weights such as 530 or 580. Android ignores `fontWeight` on a custom font, so each text takes the nearest static weight.
- Instrument Serif, italic 400 only, for the accent: one part of a title, and the unit of the streak.
- IBM Plex Mono, weight 500, for small uppercase markers, and for the text of the error report. "Plex" is a reserved font name, so its file ships as published.
- All three come from the `@expo-google-fonts` packages, one file per weight. Manrope and Barlow Condensed are removed.
- The numbers keep tabular figures, which Inter Tight has in its four weights. It is wider than Barlow Condensed, so the streak goes from 150 to 121 points up to two digits, from 130 to 112 for three and from 100 to 86 for four.

### The italic part of a title

- The translation marks it, so that each language chooses its words: `Laisse passer <i>la vague.</i>`. One part at most, in titles only. A title of one word has none.
- `Title`, in `src/ui/title.tsx`, draws the titles of screens, sheets and empty lists. The italic is a text inside the text: a screen reader and Maestro get one plain sentence. `plainText` removes the marks where a title is used elsewhere, such as the name of a yearly seal.
- Instrument Serif has no narrow no-break space, U+202F. Its no-break space, U+00A0, replaces it in the italic when it is drawn, not in the translations.
- A short italic part stays on one line: "Laisse passer", then "la vague.", as in the mock-ups, which balance their lines. When it fits the line at its current size, `Title` joins its words with no-break spaces as it draws them. The translations keep plain spaces, and so does the label that screen readers and Maestro read. A part wider than the line wraps, such as "n'a pas pu s'afficher" on a 360 point screen.
- The italic is 1.14 times the size of the text around it. The line height is 50 points for 42. Android spaces the lines evenly. iOS keeps the descent of the tallest font of each line, so a line without italic sits about 5 points closer to an italic one under it: 45.3 points between baselines, where the closest letters of today's titles, a "g" above an "f", need 44.9. At 48 points, a few titles would touch there by one or two points. A test checks the lines of every title at 360 and 390 points. This comes from the code of React Native, and is still to be seen on an iPhone.
- The italic leans out of its line, by 0.18 of the size of the title at most, and iOS cuts a text at its edges, padding included. A title has that much padding on each side, taken back by a negative margin. It also has 0.12 at the top and 0.04 at the bottom, for the accents of capitals and the tails that go past this line height. Android draws past the edges once the text has `overflow: 'visible'`. A scroll cuts at its own edges, so one that holds a title is 12 points wider on each side (`titled`, in `src/ui/scroll-view.tsx`).

### Large text

- React Native does not scale letter spacing with the text on iOS. On Android, it scales it by the system's scale even when the text is capped. The titles, the brand and the largest numbers are tightly spaced, so flust scales their size, line height and letter spacing together (`src/ui/scaled-type.ts`).
- A screen title grows up to 4/3 of its size, 56 points: what the former title of 28 points reached at a text scale of 2.0. On most screens it stays above the content while it scrolls. The title of a sheet, 26 points, grows up to the same 56 points, so 2.15, and the name of a new rank or seal, 50 points, up to 1.12. The welcome title has 57 points and does not grow: at a text scale of 2.0 on a 320 point screen, a larger one pushed the button "Commencer" out of sight.
- A title also stops growing where its longest word fills the line, since both platforms break a longer word anywhere. `src/ui/title-fit.ts` estimates the width of a word, on the safe side.
- Calendar days grow up to 1.8. At 2.0, Inter Tight would break "22" over two lines inside the ring of today.
- The days kept on the lapse screen, 72 points high, grow up to 1.1, so that three digits fit beside the emblem of the rank on a 320 point screen. The streak that ended is a line of text, which grows freely.

These caps are also listed in [0032](0032-accessibility-pass.md).

### Markers

A marker is a short label in small spaced capitals, over what it names: the date of a note, the circle of the current rank, "Ton plan" on the urge screen, "Nouveau rang" on the unlock screen. The capitals are a style, and `Marker` gives the text as the translation writes it to screen readers, which can otherwise spell a word in capitals. Section labels stay in sentence case.

## Rejected options

- A variable font, for the exact weights of the mock-ups: the approved packages hold static files only. React Native 0.88 can set the weight of one with `fontVariationSettings`, but on Android from version 8 only.
- Splitting a title in two or three translations: the order of the words would be fixed in the code, and the sentence cut for screen readers.
- `maxFontSizeMultiplier` alone on the titles: the letter spacing would not follow, and letters would touch at large sizes on Android.
- Letting titles grow freely: at a text scale of 2.0, "Verrouillage" at 84 points would be broken, and three lines of title would leave little room to the content under them.

## Consequences

- Six font files ship, 1.4 MB before compression, where the seven former ones took 0.7 MB. Inter Tight has about 300 kB for each weight.
- `test/font-file.ts` reads the bundled files. Tests check with it that every character of the translations is in the font that draws it, that figures are tabular, that the numbers fit their places, and that every title keeps its words whole on a 360 point screen. A new title in the translations is checked without a new test when it has an italic part.
- The word "flust" is in Inter Tight 700 in the app and in the lockup images, which the iOS splash shows. There it is made of outlines taken from the bundled font, with its letter spacing, the bar of the "f" joined to the "l", and the relation of the home header: a mark of 34 points, a gap of 8, a word of 33. The word is narrower than the former one, so the drawing is centered in an image of the same size, with a transparent margin on each side. The mark keeps its size on the splash, and `app.json` does not change.
- The full logos, `flust_logo_*.svg`, and the README banner made from one of them have the same drawing as the lockup, centered in files of the same size.
- The numbers are smaller than with a condensed font.

## Update 2026-12-28: one typeface

Inter Tight is now the only typeface. Instrument Serif and IBM Plex Mono leave the app, with their files and their notices.

- Three typefaces on one screen competed with each other. One word of each title was in an italic serif and small labels were in monospaced capitals, and neither said anything: the italic fell on a word because every title had to have one. The owner chose one typeface, for clearer screens.
- Titles are in weight 700 at 34 points, in place of 500 at 42. They grow up to 1.6 times that, so to about the same 54 points as before with large text. Weight, size, secondary text and space carry the hierarchy, as the [design system](../design/design-system.md#typography) says.
- The marks `<i>` leave the translations, and titles lose their full stop. `accentPadding`, the joined words and the wider scrolls that made room for the italic are gone with it.
- The labels that were markers are ordinary labels: "Nouveau rang", "Tes plans", "jours propres, conservés". Under the day of a note, the month is a caption.
- The error report reads as well in Inter Tight: it is a list of short lines, with nothing to align. A second file of 130 kB for one screen that few people open was not worth it.
- Four font files ship, about 1.2 MB before compression.
