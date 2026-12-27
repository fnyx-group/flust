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

### A screen that is always dark

The urge screen is dark in both themes. `NightScreen` gives it a nested theme and asks the root of the app for the system bars of the dark theme for as long as it is in view: the lock and a screen opened over it have the theme of the app. The route also has the dark background, for the time it takes to slide in.

## Rejected options

- Drawing every line again on each frame, as the mock-ups do, by changing the path from JavaScript or with animated props of `react-native-svg`: a flower has 48 lines and 2,352 points, and Android would fill a new image each time.
- `react-native-skia`: it could draw the real movement on the graphics processor, but it is a large native dependency for two drawings.
- Several images of the flower, each with some of the lines and its own turn: closer to the movement of the mock-ups, but the gaps between the groups show as bands.
- Images or videos made in advance: one per theme, size and rank.

## Consequences

- Building the path of the flower takes about 0.4 ms in Node on a computer, and the largest emblem 0.5 ms. The path of the flower is 21 kB of text and the one of a 48 point emblem 2 to 8 kB.
- The image of the flower takes about 3.5 MB at three pixels per point, while the screen is open.
- The cost on a phone has not been measured yet. The [manual checklist](../development/manual-checklist.md#line-drawings) has the steps.
