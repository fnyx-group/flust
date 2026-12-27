# 0067 Line drawings of the redesign

## Context

The redesign "Ondes" ([0064](0064-light-and-dark-themes.md)) draws three things with dozens of fine lines: the emblem of each rank, the flower of the breathing guide and the wave of the home screen. The animated mock-ups draw every line again on each frame. On a phone, that would keep the processor and the battery busy on the two screens that stay open the longest.

The names of the ranks changed with their drawings: water replaces magic. This text and the [ranks](../product/ranks.md) have the new names, and older decisions keep the old ones.

## Decision

### Drawing

- The shapes are computed by pure functions, `src/ui/petals.ts` and `src/ui/wave.ts`, from the formulas of the mock-ups. They return the path of an SVG. Nothing is stored as an image, so the colors follow the theme and the size is free.
- All the lines of a drawing are one path in one `Svg` of `react-native-svg`, which flust already had. Coordinates are whole numbers in a large box, which keeps the path short.
- Petals are one closed curve with a number of lobes, repeated from the inside out, each time larger and turned further. The number of lobes says the circle, and the twist says the rank in the circle.
- An emblem of 24 points has 6 lines, one of 48 has 12 and the largest 48: closer than about a point, lines melt into a flat shape. Paths are kept once built.
- A locked emblem has only its first and last lines, so that it differs from an unlocked one by its shape and not by its color alone. The mock-ups only turn it grey.

### Movement

- The drawing itself never changes. `react-native-svg` renders it once into an image, and an animation with the native driver turns, resizes or slides that image: no JavaScript and no new drawing on each frame.
- The breathing flower is the open one of the mock-ups. It shrinks to 79 percent and turns back by 9 degrees as it closes. In the mock-ups its petals also slide over each other, which a single image cannot do.
- It moves only on the inhale and the exhale, with the screen in view, flust unlocked and in the foreground (`src/features/shared/use-motion.ts`). With Reduce Motion on, it stays open.
- `react-native`'s own `Animated` is enough. `react-native-reanimated` is among the dependencies, but no screen of flust uses it.

### Screens with their own theme

The urge screen is dark in both themes, and the screen of a yearly seal violet. `FixedThemeScreen` gives such a screen a nested theme and asks the root of the app for the system bars of that theme for as long as it is in view: the lock and a screen opened over it have the theme of the app. The route also has the background of the screen, for the time it takes to slide in.

### The wave of home

- Its shape is the one of the still mock-up, at one moment of its movement. Only the number of lines changes, from 20 to 50 over the first six ranks, which are never lost. Its height depends on the screen, the text size and the texts of home, never on a lapse: the supportive line that follows one takes the place of the quote, and the content scrolls by what the undo line takes. A wave that got lower or thinner at that moment would look like a loss. It is a texture and says nothing by itself: a ring that fills had to be explained at each rank, and a wave that would rise or calm down would claim something about the person.
- It is drawn wider than the screen, so that it can slide by 12 points without showing its ends. The native driver slides it and changes its height by a tenth, over 7 seconds from one side to the other.
- It moves for 35 seconds when home comes into view, then rests. Home is the screen that stays open, and a movement without an end would keep the phone drawing for a decoration.
- It stops when home is not in view, when the app is locked or in the background, and never moves with Reduce Motion on.

## Rejected options

- Drawing every line again on each frame, as the mock-ups do, by changing the path from JavaScript or with animated props of `react-native-svg`: a flower has 48 lines and 2,352 points, and Android would fill a new image each time.
- `react-native-skia`: it could draw the real movement on the graphics processor, but it is a large native dependency for two drawings.
- Several images of the flower, each with some of the lines and its own turn: closer to the movement of the mock-ups, but the gaps between the groups show as bands.
- Images or videos made in advance: one per theme, size and rank.

## Consequences

- Building the path of the flower takes about 0.4 ms in Node on a computer, and the largest emblem 0.5 ms. The path of the flower is 21 kB of text and the one of a 48 point emblem 2 to 8 kB.
- The image of the flower takes about 3.5 MB at three pixels per point, while the screen is open.
- The path of the wave has at most 300 points and 2.7 kB of text, built in about 0.03 ms. Its image takes about 2.4 MB at three pixels per point.
- The cost on a phone has not been measured yet. The [manual checklist](../development/manual-checklist.md#line-drawings) has the steps.
