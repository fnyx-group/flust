# 0067 Line drawings of the redesign

## Context

The redesign "Ondes" ([0064](0064-light-and-dark-themes.md)) draws a few things with dozens of fine lines: the emblem of each rank, the flower of the breathing guide, the wave of the home screen, and the loop of the welcome screen and of the empty journal. The animated mock-ups draw every line again on each frame. On a phone, that would keep the processor and the battery busy on the two screens that stay open the longest.

The names of the ranks changed with their drawings: water replaces magic. This text and the [ranks](../product/ranks.md) have the new names, and older decisions keep the old ones.

## Decision

### Drawing

- The shapes are computed by pure functions, `src/ui/petals.ts`, `src/ui/wave.ts` and `src/ui/loop.ts`, from the formulas of the mock-ups. They return the path of an SVG. Nothing is stored as an image, so the colors follow the theme and the size is free.
- All the lines of a drawing are one path in one `Svg` of `react-native-svg`, which flust already had. Coordinates are whole numbers in a large box, which keeps the path short.
- Petals are one closed curve with a number of lobes, repeated from the inside out, each time larger and turned further. The number of lobes says the circle, and the twist says the rank in the circle.
- An emblem of 24 points has 6 lines, one of 48 has 12 and the largest 48: closer than about a point, lines melt into a flat shape. Paths are kept once built.
- A locked emblem has only its first and last lines, so that it differs from an unlocked one by its shape and not by its color alone. The mock-ups only turn it grey.

### The loop

- It is one ellipse, drawn 72 times as its center goes around a closed path. Two paths give the knot of the welcome screen and the shell of the empty journal, and a circle gives the two rings of the message screens.
- `LoopRoom` gives it the height that the texts around it leave, and draws nothing under 120 points, where the lines would melt. It never makes a screen scroll, and never pushes a text or a button away.
- On the welcome screen, it moves like the wave of home, with the same `useSwell`: the view that holds the drawing turns and changes size, and the drawing stays inside its square. In the empty journal, a screen that comes back often, it is still.

### Movement

- The drawing itself never changes. `react-native-svg` renders it once into an image, and an animation with the native driver turns, resizes or slides that image: no JavaScript and no new drawing on each frame.
- The breathing flower is the open one of the mock-ups. It shrinks to 79 percent and turns back by 9 degrees as it closes. In the mock-ups its petals also slide over each other, which a single image cannot do.
- It stays one image. Cut in layers of lines that turn apart from one another, it was tried with 6, 8 and 12 layers: as it closes, the layers overlap and show as bands, on a drawing that is watched for minutes.
- It moves only on the inhale and the exhale, with the screen in view, flust unlocked and in the foreground (`src/features/shared/use-motion.ts`). With Reduce Motion on, it stays open. After a return in the middle of a phase, it goes on along the rest of the same curve, so that it is always where the text says.
- The flower of a new rank or seal opens once, and there the layers are worth it. Its 48 lines are in 8 images of 6 lines, from the inside out. Folded, they lie on the first line; each one then grows and turns to its place, the outer ones last. The bands of the breathing flower do not show, since the layers only move apart, and at the end the images together are the emblem to the point.
- One value, from 0 to 1, drives the whole opening, and each layer and each text takes its part of it. Animations with delays would each need a timer in JavaScript, and could start apart. The native driver only knows straight lines between values, so a curve is given to it in 24 steps.
- The values that all movements share are in `src/ui/motion.ts` ([Motion](../design/design-system.md#motion)).
- `react-native`'s own `Animated` is enough. `react-native-reanimated` is among the dependencies, but no screen of flust uses it.

### Screens with their own theme

The urge screen is dark in both themes, and the screen of a yearly seal violet. `FixedThemeScreen` gives such a screen a nested theme and asks the root of the app for the system bars of that theme for as long as it is in view: the lock and a screen opened over it have the theme of the app. The route also has the background of the screen, for the time it takes to slide in. The welcome screen is violet too, on a route that keeps the background of the theme: it does not slide in, since the splash gives way to it at once, and the steps after it are not violet.

### The wave of home

- Its shape is the one of the still mock-up, at one moment of its movement. Only the number of lines changes, from 20 to 50 over the first six ranks, which are never lost. Its height depends on the screen, the text size and the texts of home, never on a lapse: the supportive line that follows one takes the place of the quote, and the content scrolls by what the undo line takes. A wave that got lower or thinner at that moment would look like a loss. It is a texture and says nothing by itself: a ring that fills had to be explained at each rank, and a wave that would rise or calm down would claim something about the person.
- It is drawn wider than the screen, so that it can slide by 12 points without showing its ends. The native driver slides it, leans it and changes its height, along a circle: when the slide is at its end, the height is changing the most, so the wave never stops at a turn.
- It stays one image too. In layers, each fitted to the movement of the mock-up, gaps open between the groups of lines.
- It moves for 35 seconds when home comes into view, then rests: two turns of 14 seconds, as in the mock-up, with 7 seconds to reach its speed and 7 to leave it. It always ends on the shape it has at rest. Home is the screen that stays open, and a movement without an end would keep the phone drawing for a decoration.
- It stops when home is not in view, when the app is locked or in the background, and never moves with Reduce Motion on.

## Rejected options

- Drawing every line again on each frame, as the mock-ups do, by changing the path from JavaScript or with animated props of `react-native-svg`: a flower has 48 lines and 2,352 points, and Android would fill a new image each time.
- `react-native-skia`: it could draw the real movement on the graphics processor, but it is a large native dependency for two drawings.
- Several images of the breathing flower or of the wave: closer to the movement of the mock-ups, but the groups of lines show as bands.
- Images or videos made in advance: one per theme, size and rank.

## Consequences

- Building the path of the flower takes about 0.4 ms in Node on a computer, and the largest emblem 0.5 ms. The path of the flower is 21 kB of text and the one of a 48 point emblem 2 to 8 kB.
- The image of the breathing flower takes about 3.5 MB at three pixels per point, while the screen is open.
- The eight images of a new rank take 15.6 MB at three pixels per point, and one would take 3.3 MB. Each one is cut to the size of its lines. They are freed with the screen, which opens twelve times and then once a year.
- The path of the wave has at most 300 points and 2.7 kB of text, built in about 0.03 ms. Its image takes about 2.4 MB at three pixels per point.
- The cost on a phone has not been measured yet. The [manual checklist](../development/manual-checklist.md#line-drawings) has the steps.

## Update, 2026-12-27: no more quotes

The supportive line that follows a lapse now goes under the wave, where the quote was. The wave still keeps its height: the content scrolls by what that line and the undo line take beyond the free space.

## Update 2026-12-28: drawings where they mean something

The same wave and the same flower on some twenty screens no longer said anything. A drawing stays where it is the subject, or the one image of the screen.

- They stay: the wave of home, the breathing flower, the emblems of the ranks and the opening of a new one, the loop of the welcome screen, and the flower around the shield of the filter, full while it is on and outlined otherwise.
- They go: the still waves of the help, About, language, appearance, plans, hard moments, lock, safe mode and of a request about the filter; the loop of the empty journal and the two rings; the flowers of the message screens, of the erase and of the lock settings.
- A message screen has the mark, its title and its text. While flust erases or restores, the mark stands over the title.
- `StillWave`, `LockEmblem` and the other paths of the loop leave the code. `IconFlower` has 7 petals only.

## Update 2026-12-30: the wave and the breathing flower draw their lines again

The wave of home is no longer one image that slides: each of its lines moves, and it rests after 60 seconds instead of 35 ([0070](0070-lines-that-move.md)). What the wave says and its number of lines stay as above. It takes more of the free height of home. The breathing flower is no longer one image that shrinks either: its lines grow apart and turn as it opens, at the same size and in the same rhythm. `react-native-reanimated` is now used, for these two drawings. A third drawing of the same kind, a wave that calms down, is on the screen that follows "J'ai tenu". The other movements of this decision do not change.

## Update 2026-12-30: the wave leaves room for the line of a lapse

The wave kept its height after a lapse, so that it would not look like a loss, and the content scrolled instead. On a phone of 411 by 914 points, the row of the check-in was then cut in half until midnight, which looked worse. The wave now gets lower by the line that shows that day, and by nothing more: at the default text size, home stays whole. A low wave has fewer lines, as on a small screen.

The lines went into the space around the wave, up to "sans interruption", and could reach it. They now stay in the height of the wave, with 12 points free above and under it. `home-fit.test.ts` looks for the highest and the lowest points of the movement, with and without a finger.

## Update 2026-12-30: a wave on the lock screen

The lock screen has a drawing again: the wave of home, slower and in a darker violet, on the violet of the mark ([0064](0064-light-and-dark-themes.md#update-2026-12-30-a-violet-lock-screen)). It is the one image of that screen, and says nothing of the person. The lock no longer has the theme of the app: it asks for its own system bars, over those of the screen under it.

## Update 2026-12-30: the breathing flower is still images again

The breathing flower has full petals and no line any more. It is made of two still images that the native driver moves, as in this decision ([0070](0070-lines-that-move.md#update-2026-12-30-a-flower-with-full-petals)).

## Update 2026-12-30: the waves that move have no lines any more

On a real iPhone, the thin lines of the wave shimmered as they moved, which was unpleasant to look at. The wave of home, the one of the lock screen, the one of the calm screen and the one of "Surfer l'envie" are now four translucent veils that slide over one another, without a line ([0070](0070-lines-that-move.md#update-2026-12-30-veils-of-silk-that-answer-a-tap)).

- The number of lines grew with the first six ranks. The veils do not depend on the ranks: the row of the rank already says it, and four fills leave nothing to count.
- What does not move, or moves in one piece, keeps its lines: the emblems, the loop, the tiles and the rings, the flower of a new rank and the one of the filter.
