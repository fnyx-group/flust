# 0026 Android splash symbol

## Context

From Android 12, the system draws the splash screen itself: an icon centered in a circle, about two thirds of its size, with anything outside cut off. The wide flust lockup does not fit and was cropped.

## Decision

- On Android, the splash shows the violet symbol alone (`assets/brand/flust-symbol.png`, 1024 px square, 96 dp wide). The PNG is rendered from `flust_symbole_violet.svg`, scaled so every point stays inside the circle. The [update of 2026-12-26](#update-2026-12-26-the-mark-on-violet) replaces it with the whole mark.
- iOS keeps the lockup.

## Consequences

- The splash looks the same on Android 12 and later and on older versions, which use the same image.
- A change to the symbol means rendering the PNG again, with the same margins.

## Update, 2026-12-26: the mark on violet

The owner chose a new mark for the redesign "Ondes": the same symbol, in black on a violet rounded square ([Design system](../design/design-system.md#mark)). A black symbol alone would not show on the dark background of the splash.

- On Android, the splash shows the whole mark, `assets/brand/flust-app-icon.png`, in place of the violet symbol. It is still 1024 px square and 96 dp wide, and now fills its image. The system's circle is 192 dp wide and the corners of the mark stay 58 dp from its center, so nothing is cut off.
- iOS keeps the lockup, with the mark in place of the violet symbol. It is 243 points wide instead of 200, so that the name keeps its size.
- `scripts/build-icons.sh` renders both images from the SVG files of `assets/brand`.

## Update 2026-12-26: a light and a dark splash

The splash follows the phone's theme, with the background of the light or the dark theme and the same image on Android. On iOS, the lockup has a dark word on the light background ([0064](0064-light-and-dark-themes.md)).

## Update 2026-12-27: the word in Inter Tight

On iOS, the word of the lockup is redrawn in the new font of the app, which is narrower ([0065](0065-ondes-typography.md)). The image keeps its size and its 243 points, with the drawing centered in it, so the mark keeps its size and the font size of the word goes from 120 to 125 for a mark of 129.

## Update 2026-12-27: a dark splash on every phone

The dark theme is now the default of flust, and the choice of another one is not known before the encrypted database opens ([0064](0064-light-and-dark-themes.md#update-2026-12-27-dark-by-default)). The splash has the dark background on every phone, whatever its theme, with the same images: the mark on Android, the lockup with a light word on iOS. The lockup image with a dark word is no longer drawn.

## Update 2026-12-30: the symbol on violet

The owner chose a violet splash, like the lock screen and the welcome screen ([0064](0064-light-and-dark-themes.md#update-2026-12-30-a-violet-splash)). The square of the mark has the same violet and would not show, so the splash shows the symbol without it.

- On Android, the image is `assets/brand/flust-symbol.png`, drawn from `flust_symbole_noir.svg`. It is 1024 px square and 112 dp wide, the box of the symbol on the lock screen. The symbol is 92 dp high, and its corners stay 55 dp from the center, inside the system's circle, whose radius is 96 dp.
- On iOS, the lockup is `assets/brand/flust-lockup-violet.png`, drawn from `flust-lockup-violet.svg`. It is the drawing of the lock screen on an iPhone at the default text size: the symbol in a box of 112 points, and the name under it at 58 points, in `#0C0914`. With the lock on, the same mark then shows on both screens, higher on the second one. Without its square, the symbol beside the name looked small and far from it. The name is made of the outlines of the other lockups, since a launch screen cannot use a font of the app. The image is 180 points square, with the drawing in its middle.
- `flust-app-icon.png` and `flust-lockup.png` are no longer drawn. The SVG files they came from stay.
