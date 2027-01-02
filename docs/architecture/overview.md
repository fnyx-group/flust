# Architecture overview

flust is an Expo app for iOS and Android, written in TypeScript. Everything runs on the device: there is no backend. The one network access is the Android content filter, which forwards the allowed DNS lookups ([0033](../decisions/0033-android-filter-network-access.md)).

## Routing

Navigation uses Expo Router. Each file in `src/app/` is a screen and `_layout.tsx` files define navigators. The root layout (`src/app/_layout.tsx`) is a stack whose screens are protected by the session: the onboarding is the only screen until a journey exists, and the tabs, the emergency screen and the lapse screen only exist afterwards. See [0012 Onboarding flow](../decisions/0012-onboarding-flow.md).

`app.json` enables two experiments:

- `typedRoutes`: route paths are type-checked.
- `reactCompiler`: components are memoized by the React Compiler, so manual `useMemo` and `useCallback` are rarely needed.

## Source layout

`src/app/` contains routes only. Logic lives outside the routes, in layers whose imports are enforced by lint (see [Conventions](../development/conventions.md#layers)):

| Folder          | Purpose                                               |
| --------------- | ----------------------------------------------------- |
| `src/app/`      | Screens and navigators                                |
| `src/features/` | Screens and hooks: one folder per feature, and shared |
| `src/domain/`   | Pure logic: streaks, ranks, dates                     |
| `src/data/`     | Storage and crypto                                    |
| `src/ui/`       | Shared components and theme                           |
| `src/lib/`      | Shared infrastructure such as i18n                    |
| `modules/`      | Native modules                                        |
| `assets/`       | Brand and images                                      |

Folders are created when their first code lands.

## Native modules

Reminders on Android use `modules/flust-reminders`, a Kotlin module that sets local alarms and shows notifications, so the app links no Firebase code ([0021](../decisions/0021-local-notifications.md)). iOS uses `expo-notifications`.

`modules/flust-privacy`, in Swift and Kotlin, reads a clock that keeps running while the phone sleeps, for the wait between unlock attempts and the relock after time away ([0023](../decisions/0023-app-lock.md), [0024](../decisions/0024-lock-wait.md)). On Android, it also sets `FLAG_SECURE` on the app's window as the activity is created, in place of `expo-screen-capture`, which is not linked there ([0025](../decisions/0025-screen-privacy.md)), asks the keyboard not to learn what is typed in text fields ([0036](../decisions/0036-keyboard-learning.md)), and gives the icons of the system bars the shade of the theme, light over the dark window before JavaScript runs ([0064](../decisions/0064-light-and-dark-themes.md)). On both, it changes the icon of the discreet mode ([0060](../decisions/0060-discreet-mode.md)) and holds the action of a long press on it ([0073](../decisions/0073-urge-from-the-icon.md)).

The content filter of V0.2 needs platform APIs that Expo does not expose ([0038](../decisions/0038-content-filter.md)). On Android, `modules/flust-filter` runs a local VPN that carries DNS only, matches names against lists compiled at build from `lists/` ([0039](../decisions/0039-filter-lists-and-licenses.md)) and sends allowed lookups over DNS over TLS, or DNS over HTTPS where that is blocked, to Quad9, then DNS.SB, then Cloudflare ([0033](../decisions/0033-android-filter-network-access.md), [0051](../decisions/0051-resolver-chain-dns-sb.md), [0069](../decisions/0069-filter-through-https.md)). Every Android build declares it ([0041](../decisions/0041-filter-network-permissions.md)). On iOS, the same module sets Apple's Screen Time filter in Swift, with no extension ([0057](../decisions/0057-ios-content-filter.md)). The same screens serve both filters, and what each one says and offers is described in one place. The iPhone filter is turned on only after a tap, and erasing everything turns it off. The module also blocks the apps, categories and sites chosen in Apple's picker, in a store apart from the filter's ([0071](../decisions/0071-block-apps-on-iphone.md)), and can keep apps from being deleted, in a third one ([0077](../decisions/0077-keep-apps-on-iphone.md)).

`modules/flust-backup`, in Swift and Kotlin, writes and reads the encrypted backup, with Argon2id and AES-256-GCM ([0054](../decisions/0054-encrypted-backup.md), [0062](../decisions/0062-ios-argon2id.md)). It also shows the system's dialogs: "save as" for the backup and the readable export ([0055](../decisions/0055-readable-export.md)), and "open" for the restore of a backup.

`modules/flust-video`, in Swift and Kotlin, keeps the marker that lets the next launch finish an erase cut short, and nothing else. Its name comes from the video journal, an idea whose code was removed ([0053](../decisions/0053-video-journal-encryption.md)).

They live in `modules/` as local Expo modules. Any native code requires a development build, Expo Go cannot load it.

`ios/` and `android/` are generated by prebuild and are not committed. Native configuration goes through `app.json` and config plugins.

## Local storage

User data is stored on the device only and encrypted at rest. Encryption keys are held by the platform keystores (Keychain on iOS, Android Keystore on Android). See [0001 Local-first](../decisions/0001-local-first.md) and the [threat model](../security/threat-model.md).

The data lives in one SQLCipher database opened by `src/data/open-storage.ts`, which also handles missing keys, damaged files and schema migrations. `EraseGate`, at the top of the root layout, first finishes an erase that was cut short ([0053](../decisions/0053-video-journal-encryption.md)). `LaunchGate`, below it, counts the launch and opens safe mode after two launches in a row that never reached a first screen ([0028](../decisions/0028-error-boundaries-and-safe-mode.md)). Below it, `StorageGate` opens the database before any screen is shown and provides the repositories to features through `useStorage()`. `SessionGate`, below it, loads the journey, the chosen language and theme and the onboarding draft before the splash screen hides. See [0011 Encrypted SQLite storage](../decisions/0011-encrypted-sqlite-storage.md).

## Errors

Each route exports an Expo Router `ErrorBoundary`, and the root layout exports one for the gates. Fallbacks show static text only and record what they caught in the error log, an AES-GCM file with its own key, outside the database, so safe mode can read it. Global JS errors and, in release builds, unhandled promise rejections are recorded too. See [0028](../decisions/0028-error-boundaries-and-safe-mode.md) and [0029](../decisions/0029-local-error-log.md).
