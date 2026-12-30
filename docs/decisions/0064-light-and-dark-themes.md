# 0064 Light and dark themes

## Context

The app had a single dark theme ([0034](0034-visual-refresh.md)). On 2026-12-26, the owner chose the redesign "Ondes", with a light and a dark theme that follow the phone by default. It comes in several branches. This decision covers the two palettes and the setting, on the screens as they are. The default changed the next day: the [update of 2026-12-27](#update-2026-12-27-dark-by-default) replaces what is said here of the default and of the time before the database opens.

flust keeps settings in its encrypted database only, which opens after the splash screen. Until then, it cannot know which theme was chosen.

## Decision

- Two themes, `light` and `dark`, with the same roles, named after what they are for. A color that text sits on has its own text color. The primary button no longer has the accent color: it is black in the light theme and violet in the dark one. Emblems, switches and the cards that warn have their own roles too.
- "Apparence" in the settings, beside the language: "Comme le téléphone" (the default), "Clair", "Sombre". The choice is stored first, then applied at once.
- The choice is kept like the language: a row of the `setting` table, in the encrypted database. A missing or unknown value means the phone's theme. It is in the encrypted backup ([0054](0054-encrypted-backup.md)) and, like every setting, not in the readable export ([0055](0055-readable-export.md)). Erasing everything goes back to the phone's theme.
- Before the database opens, flust follows the phone: the splash, an erase cut short, safe mode and the storage failure screens. The choice is applied as storage opens, before the lock screen, while the splash still covers the app. The only screens shown in the phone's theme are then the ones that come before storage, and the splash itself.
- `Appearance.setColorScheme` gives the choice to what the system draws inside flust. On Android, the activity handles the change of `uiMode`, so nothing is created again. On iOS, it sets the style of the windows. Each new root asks again, since `expo-system-ui` goes back to the phone's theme each time Android creates the activity.
- With the filter on, Android keeps the process of flust, and its JavaScript, after the app is swiped away. React Native tells JavaScript of a change of theme only from an open activity, and JavaScript reads the theme once. `PhoneTheme`, in `modules/flust-privacy`, therefore asks React Native's `AppearanceModule` to compare the theme each time Android creates the activity, before the first screen is drawn. Reading it again in JavaScript would not be enough: the module also remembers the last theme it sent, and would keep quiet about a later change to that one.
- React Native sets the buttons of the Android navigation bar only when the activity is created. `setDarkNavigationBar`, in `modules/flust-privacy`, sets them on each change.
- The window before the first screen has the background of each theme: the light one from `app.json`, the dark one from `plugins/with-android-night-window.ts`.
- The word "flust" has a single color, the text color, in the app, the splash, the logo files and the README banner.
- Notifications on Android take the violet of the mark, `#A38BFF`, in both themes.

A few shades of the mock-ups were under the contrast this app keeps, 4.5:1 for text and 3:1 for shapes, and were changed:

| Shade                               | Mock-up              | Here                  | Contrast before, then after           |
| ----------------------------------- | -------------------- | --------------------- | ------------------------------------- |
| Outlines of fields and chips, light | `#95929E`, `#9996A3` | `#85828D`             | Under 3:1, then 3.24:1 on the surface |
| Switch off, light                   | `#A7A5AD`            | `#85828D`             | Under 3:1, then 3.24:1 on the surface |
| Switch off, dark                    | `#64626A`            | `#74727B`             | 2.59:1, then 3.28:1 on the surface    |
| Clean days and chosen mood, light   | `#A38BFF`, dark text | `#7452DF`, white text | 2.35:1, then 4.51:1 on the surface    |

The last one is the violet the mock-ups already give to a switch that is on. The chosen segment of a control is a panel close to the surface around it, so it has an outline. Dimmed text and locked emblems, which the mock-ups do not show in every state, have shades of the same greys. The lit facet of an emblem is fainter in the light theme, 25% rather than 30%, so that the details cut out of it stay at 3:1.

What stays fixed in every theme: the mark, black on violet, and the notebook of the discreet mode. The screens that keep one theme, such as the breathing guide, come with a later branch.

## Rejected options

- Keep a copy of the choice outside the database, to have it at the first frame: it would be written in clear on the phone, for a gain of one splash screen.
- `SystemUI.setBackgroundColorAsync`, for the color behind the app: it stores the color in clear in the preferences of the phone, and with it the choice. A view at the root has the background color instead. For the same reason, `app.json` sets no background color for iOS.
- Recreate the app when the theme changes: a screen would lose what is being typed.
- A pure black theme, or colors chosen by the person: each adds pairs to check, and the redesign has neither.

## Consequences

- On a phone without a dark setting, which is most of Android 7 to 9, "Comme le téléphone" is light.
- A person whose choice differs from the phone sees the splash in the phone's theme at each launch.
- Android's own dialogs, such as the one that saves a file, belong to other apps and follow the phone.
- A new color needs a role in both themes, and `src/ui/theme.test.ts` checks its contrast in both. `test/theme-switch.test.tsx` compares each main screen after a change of theme with the same screen opened in that theme.
- No permission, no dependency new to the app and no change of cryptography. `modules/flust-privacy` now declares `androidx.core` and `react-android`, which the app already ships.

## Update 2026-12-27: dark by default

The owner decided that the dark theme is the default of flust. "Comme le téléphone" and "Clair" stay as choices.

- A missing or unknown value now means the dark theme: a new install, everything erased, a backup without a theme, a value written by another version. "Comme le téléphone" was already stored as a value of its own, `phone`, when chosen, and still is. It follows the phone as before, also in the background, locked, or after flust is swiped away with the filter on.
- No version with the setting was released, so nothing is migrated. On a test build, a person who never opened the setting goes from the phone's theme to the dark one. A person who chose "Comme le téléphone" there keeps it.
- The settings list "Sombre", "Clair", then "Comme le téléphone". The default comes first, as "Langue de l'appareil" does in the list of languages.
- Before the database opens, flust is dark on every phone: the splash, an erase cut short, safe mode and the storage failure screens. `app.json` has a single splash and a single window background, the dark ones. `plugins/with-android-dark-window.ts`, which replaces `with-android-night-window.ts`, gives the splash light icons in both system bars, and `UIStatusBarStyle` does the same for the launch screen of iOS.
- On Android, the icons of both system bars have the shade of the phone's theme as the activity is created. `PhoneTheme` sets them for the dark window just after, before the first frame. `setDarkSystemBars` then replaces `setDarkNavigationBar`: it sets the status bar too, and both again each time the activity comes to the foreground. React Native drops a change of the status bar made while there is no current activity, as when Android has just created one again, and a light app could have kept white icons.
- On Android 12 and 12L, the splash screen library sets both bars again from the theme of the app as the splash goes away, after JavaScript. The status bar there follows the light or dark theme that the system was asked for.
- `userInterfaceStyle` stays `automatic`. On iOS, `dark` would write `UIUserInterfaceStyle` in `Info.plist`, and the phone's theme could no longer be read. On Android, `expo-system-ui` would force the dark theme each time the activity is created, and "Comme le téléphone" would show a dark screen first.
- For the same reason, flust draws its first screens in the dark theme but asks the system for nothing until the choice is read. `Appearance` gives the theme of the app, not the phone's: with the dark theme asked for, it would still say dark for a moment after "Comme le téléphone" is read, on a light phone.
- The light lockup image of the iOS splash is gone. Its SVG file stays, for a light background.

What this changes:

- A person who chose the light theme, or whose phone is light with "Comme le téléphone", sees a dark splash at each launch, then the light app. The choice is still in the encrypted database only: a copy in clear, to have a light splash, stays rejected.
- The window behind the app is always dark on Android. With the light theme, it can show for a moment when Android creates the activity again, after a change of the font size for example.
- On iOS, `Info.plist` sets the icons of the status bar for the launch screen only. React Native then takes the default style until JavaScript sets one, so on a light phone the icons can be dark over the end of the splash.
- What the system itself draws over a screen that comes before the database, such as the share sheet of the error report in safe mode, follows the phone.
- On a light phone with Android 12 or 12L, a screen that comes before the database, such as a storage failure, can have dark icons in the status bar: the system has not been asked for a theme yet when the splash goes away. They are right again once flust comes back to the foreground.
- On a phone without a dark setting, a new install is now dark. "Comme le téléphone" is still light there.

## Update 2026-12-28: a white ground

Cream backgrounds and violet cards on every screen left no color for what needs one. The owner asked for clearer screens, with fewer signs.

- The light theme has a plain white ground and neutral greys: background `#FFFFFF`, surface `#F3F3F4`, separator `#E2E2E5`, text `#111113`, secondary text `#5E5E66`, muted `#6B6B73`. A test keeps the three channels of each grey within 8 of one another. The dark theme does not change.
- The pale violet grounds of the help, of About, of two steps of the onboarding, of the filter's sheet and of two message screens are gone, in both themes. Every screen has the ground of its theme. The welcome screen and a yearly seal stay violet, and the urge screen dark.
- Violet marks what is active, chosen or done, and the main button. A section label is in secondary text over a group of rows, and in the text color over a paragraph or a question.
- A colored card is a warning: a file that is not encrypted, a passphrase that cannot be found again, what cannot be undone. The quiet and calm tones of `HintCard` are gone, and what they held is a line of text. The tag of a filter that does not protect, or that flust cannot confirm, is on the caution surface too. The plans, the days that a lapse keeps, the state of the filter and the chosen file have no card either.
- The accent surface, `#EFEBFF` in the light theme, is only for a choice that is made.

## Update 2026-12-30: a violet lock screen

The owner chose a lock screen on the violet of the mark, in both themes, with its cover. It has the colors of the welcome screen, so the two share the theme `violet`. The system bars have dark icons while the lock or its cover shows, and those of the theme come back with the unlock, or with the help opened from the lock screen.

On this violet, a disabled text at the usual 40 percent reaches 2.23:1. A theme now says how far its buttons fade when they are off: 55 percent on the violet, for 3:1, and still 40 elsewhere.

## Update 2026-12-30: a violet splash

The owner chose the violet of the lock screen and of the welcome screen for the splash too, on every phone, with the images of [0026](0026-android-splash-symbol.md#update-2026-12-30-the-symbol-on-violet). What comes after it does not change: safe mode, an erase cut short and the storage failure screens stay dark, and so does the window behind the app.

- `plugins/with-android-dark-window.ts` now asks for dark icons in both system bars during the splash, and `UIStatusBarStyle` does the same for the launch screen of iOS.
- From Android 13, the system does not follow that request while the splash shows. It chooses the shade of the icons from the luminance of the background, and asks for dark ones only above 0.5. This violet is at 0.33, so the icons can be white, at 2.73:1. Only a lighter violet would change that, and the splash would no longer match the screens after it.
- On Android 12 and 12L, the status bar takes the theme of the app while the splash fades, so its icons can be white for that moment over the violet lock screen or welcome screen.
- On iOS, the shade of `Info.plist` lasts until React Native starts. The icons then follow the phone's theme, and are white from the time JavaScript draws the dark theme until the first screen: they can turn white over the end of the splash.
- The dark window can now be seen where the dark splash hid it. With the filter on, when flust is opened again after it was swiped away, the splash does not wait for the first screen, and a dark moment can come between the two.
