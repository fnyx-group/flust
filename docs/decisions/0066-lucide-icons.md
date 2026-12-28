# 0066 Icons and controls of the redesign

## Context

The redesign "Ondes" ([0064](0064-light-and-dark-themes.md)) draws its icons with [Lucide](https://lucide.dev), and gives new shapes to buttons, rows, chips and fields. flust had about thirty icons of its own, one component each, and rows in cards with tinted icon tiles ([0034](0034-visual-refresh.md)). The redesign needs about fifty icons.

## Decision

### Icons

- The icons come from `lucide-react-native` 1.96.0, approved by the owner. It is under the ISC license, and the icons that come from Feather are under the MIT license. Its license file holds both texts, and the Licenses screen shows it. The package has no native code of its own and draws with `react-native-svg`, which flust already had.
- `src/ui/icons.tsx` is the only file that imports the package. It names each icon after its use in flust, so changing a drawing is one line. ESLint rejects the package in the other layers.
- Each icon is imported by itself, from `lucide-react-native/icons/<name>`, and ESLint rejects the index, which would bring thousands of drawings into the app. The files are read by their current names: names such as `trash-2` only lead to them.
- One stroke, 1.75, which the mock-ups use for most of their icons. They have others for the tab bar, the buttons and the checks: between 1.65 and 2.4.
- Jest cannot require the `.mjs` files that the package gives React Native, so one line of `jest.config.js` makes the tests, and only them, read the CommonJS files shipped next to them. If an update moves those files, the tests stop with the name of the file and of that setting.
- The mark, the emblems, the seal, the notebook app icon, the app icons and the notification icon stay flust's own.

### Controls

- The shapes and sizes of the mock-ups, listed in the [design system](../design/design-system.md#controls). Heights are minimums, and touch targets keep at least 44 points.
- Rows lie on the background of the screen, between lines, and their icons are in the text color, without a tile.
- The icon at the end of a button gives its room to the label above a text scale of 1.3, so that no word is broken.
- The label of a field is above it and stays while the person types. It is hidden from screen readers, which read the label of the field itself.

Where the mock-ups fall short of the contrast flust keeps, or rely on color alone:

- The chosen segment has an outline: its white is too close to the grey around it.
- The outlines and the switches keep the shades of [0064](0064-light-and-dark-themes.md).
- A field that has the focus also gets a thicker outline, not only another color.
- The check of a chosen chip has a violet of its own in each theme (`checkOnText`), since the chip is filled with the text color.

## Rejected options

- Keeping flust's own drawings and adding the missing ones: some twenty icons to draw, check and keep consistent.
- Copying the paths of the icons into the repository: no dependency, but updates and license notices by hand.
- Importing from the index of the package and relying on the bundler to drop the rest: the size of the app would then depend on a setting of the bundler.
- Compiling the `.mjs` files for Jest: it loads them as ES modules whatever the transform. The flag of Node that would allow it is experimental and changes how all the tests run.

## Consequences

- The JavaScript of a release grows by about 33 kB, for the icons, the controls and the license notice together: 3,947,504 to 3,980,760 bytes on Android, 3,674,048 to 3,707,448 on iOS. The bundles hold the icons that `src/ui/icons.tsx` imports and the package's 14 shared files.
- The colors of the sections, such as green for protection, are no longer repeated on icons, chips and switches. They stay on the section labels.
- A new icon is one import and one line in `src/ui/icons.tsx`. knip reports one that is no longer used.

## Update 2026-12-28: fewer icons

An icon on every button and every row said nothing that the words beside it did not, and hid the few that help. An icon now has to help to act or to find.

- A button has an icon only when it shares or leaves the app: the error report, the directory of the help, the settings of the phone. No arrow after "Continuer", no check after "Enregistrer".
- The rows of the settings and of home keep theirs. The others have their words: data, reminders, filter, "Parcours", About, reasons, export, safe mode. So do the choices of a reason, of a theme and of a language.
- The back, close and calendar buttons have no outline. Each is 48 points wide and high, all of it a touch target, without a hit slop: a scroll refuses the touches outside its bounds. The icon lines up with the text at the edge of the screen.
- A tag keeps the globe of the country and of the language, and the timer of the urge screen.
- The arrow out at the end of a row that leaves the app, the chevrons, the call and message buttons of the help, the check of a chosen chip and the icon of a warning stay.
- `src/ui/icons.tsx` loses about half of its icons, and `TextRow`, `SwitchRow`, `CheckList`, `RadioGroup`, `RadioRows` and `TextField` no longer take one.
