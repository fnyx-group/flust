# 0064 Light and dark themes

## Context

The app had a single dark theme ([0034](0034-visual-refresh.md)). On 2026-12-26, the owner chose the redesign "Ondes", with a light and a dark theme that follow the phone by default. It comes in several branches. This decision covers the two palettes and the setting, on the screens as they are.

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
