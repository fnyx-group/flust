# Conventions

## Code style

- TypeScript in strict mode, with `noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch` and `noImplicitReturns`. Type errors are fixed, not silenced: no casts or non-null assertions unless there is no other way.
- Prettier formats everything: single quotes, trailing commas, 100 columns.
- ESLint uses `eslint-config-expo`, with `eslint-config-prettier` turning off formatting rules, plus the project rules below (`eslint.config.js`). TypeScript files are linted with type information, through the TypeScript project service.
- Self-explanatory code. Comments are written in English and only explain a non-obvious reason (why, not what). No commented-out code, no banner comments, no emojis.
- Small, focused functions and files.
- Kotlin is linted by ktlint 1.8.0 (`scripts/ktlint.sh`, rules in `.editorconfig`): the IntelliJ IDEA style with two spaces and 140 columns, without the rules that would fold signatures onto one line or add blank lines between `when` branches, commented declarations and the `@Field` properties of Expo records. Run it with `KTLINT=<jar> scripts/ktlint.sh`, add `--format` to fix what it can; `scripts/ktlint.sh --download <dir>` fetches the pinned jar and checks its hash.

## Text

No tracked text file holds the typographic signs the website forbids: em and en dashes, the middle dot, bullets, arrows, guillemets and curly quotes, the ellipsis, the check mark, the multiplication and almost equal signs, and the zero width characters. Write `-`, straight quotes and `...`. A test that must name one of them writes it as an escape, such as `\u2014`. The third-party texts of `lists/sources/` and `licenses/` are kept as published, and so are the notices generated from them, `src/features/settings/third-party-licenses.android.json` and `third-party-licenses.ios.json`. `pnpm check:docs` (`scripts/check-docs.ts`, rules in `scripts/docs/rules.ts`) checks this, and that every internal link of a Markdown file leads to a tracked file, and to one of its headings when it names one. It also fails when a decision of `docs/decisions/` is not in `docs/README.md`, or when two have the same number. The code points are listed in `scripts/docs/rules.ts`.

## Layers

Code in `src/` is split into layers. A layer may only import from the layers listed for it; ESLint fails on any other import.

| Layer           | Contains                                     | May import                    |
| --------------- | -------------------------------------------- | ----------------------------- |
| `src/domain/`   | Pure logic: streaks, ranks, dates            | nothing else in `src/`        |
| `src/data/`     | Storage                                      | `domain`, `lib`               |
| `src/features/` | Screens and hooks                            | `domain`, `data`, `ui`, `lib` |
| `src/ui/`       | Shared components and the theme              | types from `domain`           |
| `src/app/`      | Routes, kept thin: they delegate to features | `features`, `ui`, `lib`       |
| `src/lib/`      | Shared infrastructure, such as i18n setup    | nothing else in `src/`        |

- `src/domain/` must not depend on React, React Native, Expo or i18n packages, so it stays testable in isolation.
- `src/ui/` may use `import type` from `domain`, never runtime code.
- Imports between folders use the `@/` alias (`@/domain/streak`). Parent-relative imports (`../`) are forbidden in `src/`, because the layer check reads the import path and cannot see through them.
- Folders are created when the first code lands in them, never with placeholder files.

## Errors

Code in `src/domain/` does not throw for expected failures, such as a start date in the future or a lapse before the start. It returns a `Result` (`src/domain/result.ts`): `{ ok: true, value }` or `{ ok: false, error }`, where `error` is a string literal type such as `'lapse-in-future'`. Callers must handle every error case, and the type checker lists them.

Unexpected errors are caught by the error boundary each route exports, and recorded in the local error log without their message ([0028](../decisions/0028-error-boundaries-and-safe-mode.md), [0029](../decisions/0029-local-error-log.md)). A new route exports `ScreenErrorBoundary` as `ErrorBoundary`; a test checks it.

Repositories in `src/data/` never reject either: `attempt` (`src/data/storage-error.ts`) turns an error thrown by the database into `'storage-failed'`, and a new repository method goes through it. A promise is awaited, or handled with a rejection handler. `void` marks one left on its own, such as a repository call in an effect, only when it cannot reject or its rejection does not matter; a comment gives the reason when it is not a repository call. ESLint rejects a promise left without either.

Domain functions never read the clock. They take the current time, `now`, as a UTC timestamp in milliseconds, so they stay deterministic and testable.

## Lint rules

- The icons come from `src/ui/icons.tsx`, the only file that may import `lucide-react-native`, one icon at a time. ESLint rejects the package elsewhere, and its index everywhere, except for types ([0066](../decisions/0066-lucide-icons.md)).
- No hard-coded colors in `src/` outside `src/ui/palettes.ts` and `src/ui/fixed-colors.ts`: no hex literal, no `rgb()`, `hsl()` or `hwb()`, and no color name such as `'white'` given to a color property (`transparent` is allowed). Use a color of the theme, read with `useTheme` or `makeStyles` from `src/ui/theme-context.tsx`: only that file and the contrast tests may import a palette ([Design system](../design/design-system.md#colors-in-code)). The fixed colors are only for the mark and the notebook app icon of the discreet mode.
- No literal user-facing text in JSX outside tests: text children, string expressions, and attributes such as `accessibilityLabel`, `accessibilityHint`, `placeholder`, `title`, `label` and `alt`. All text goes through i18n with `t()`. Text made only of punctuation or spaces, such as a separator, is allowed.
- Packages and APIs that touch privacy or the phone's sleep are used from one file each: `expo-notifications`, `expo-local-authentication`, `expo-screen-capture`, `expo-keep-awake`, and `Share` from `react-native` (`src/features/errors/share-report.ts`). Other files may import their types.
- No network APIs in `src/`: the globals `fetch`, `XMLHttpRequest`, `WebSocket` and `EventSource`, `expo/fetch`, `expo-file-system/legacy`, the `downloadFileAsync` and `upload` methods, and the remote SVG components of `react-native-svg` (`SvgUri`, `SvgCssUri`, `SvgFromUri`, `SvgWithCssUri`, `fetchText`) ([0030](../decisions/0030-production-android-permissions.md)).
- Every `Pressable` has an `accessibilityRole` (or `role`), and every `TextInput` an `accessibilityLabel` (or `aria-label`). A `Pressable` hidden from screen readers with `importantForAccessibility="no"` and `accessibilityElementsHidden`, such as a sheet backdrop, is exempt. The `Touchable` components, a `Text` with `onPress`, and `Pressable` or `TextInput` animated or under another name are rejected, so that the rule sees every control ([0032](../decisions/0032-accessibility-pass.md)).
- `colors.locked` is used only by `src/ui/rank-emblem.tsx`, for the lines of locked emblems: it is too faint for text. Dimmed text uses `colors.muted`, and control outlines `colors.outline`.
- `colors.danger` is only for destructive actions and emergency numbers ([0034](../decisions/0034-visual-refresh.md)), used by `src/ui/button.tsx`, `src/ui/nav-row.tsx`, the settings and erase screens, and the help screen. Elsewhere, a destructive control goes through `Button` or `NavRow`.
- Type-aware rules from `typescript-eslint`, chosen for the bugs they catch: a promise left unhandled (`no-floating-promises`) or passed where a callback returns nothing (`no-misused-promises`), a `switch` on a union that misses a case even with a `default` (`switch-exhaustiveness-check`), a promise returned from a `try` without `await`, so that its `catch` never sees the error (`return-await`), and `await-thenable`, `only-throw-error`, `prefer-promise-reject-errors`, `no-base-to-string`, `restrict-template-expressions`, `no-meaningless-void-operator` and `no-unnecessary-type-assertion`. They make `pnpm lint` about 30 percent slower.
- `Pressable` comes from `src/ui/pressable.tsx`, which drops the second tap of a double tap when something has just come under it. ESLint rejects the one of `react-native`, except in the tab bar ([0048](../decisions/0048-router-per-root.md#update-2026-12-28-a-late-tap-does-nothing)).
- `useRouter` comes from `src/features/navigation/use-router.ts`, which opens a screen once however many taps ask for it. ESLint rejects the one of `expo-router`, except in the hooks that navigate from an effect ([0048](../decisions/0048-router-per-root.md)).
- `useFocusEffect` comes from `src/features/navigation/use-focus-effect.ts`. The one of `expo-router` 58.1 misses the focus of a screen that takes the place of another one as a guard of the stack changes, such as home when the onboarding ends, and does not run there until the next change of screen. ESLint rejects it. `useIsFocused` has no such gap.
- React hooks rules and the React Compiler rules from `eslint-plugin-react-hooks` (included by `eslint-config-expo`) are errors, including `exhaustive-deps`.

## React Compiler

The React Compiler is enabled by `experiments.reactCompiler` in `app.json`; `babel-preset-expo` applies it. Code must follow the Rules of React so that the compiler can memoize it, which the lint rules above check.

## Dependencies

- pnpm installs only versions published at least one day earlier (`minimumReleaseAge: 1440` in `pnpm-workspace.yaml`), so a compromised release has time to be caught and pulled before it reaches the lockfile.
- Dependency build scripts are denied, and new dependencies are added with `pnpm expo install` ([Setup](setup.md#dependencies)).
- CI fails on a moderate or worse advisory in a production dependency (`pnpm audit --prod --audit-level moderate`), and on a pull request that adds a dependency with one. An advisory that does not apply is ignored in `auditConfig.ignoreGhsas` of `pnpm-workspace.yaml`, with its reason, and reviewed at each Expo update ([0037](../decisions/0037-ci-native-builds.md)).

## Unused code

[knip](https://knip.dev) reports unused files, exports and dependencies (`pnpm knip`, configured in `knip.json`). Routes in `src/app/` are its entry points.

## Tests

- `test/setup.ts` makes `fetch`, `XMLHttpRequest`, `WebSocket` and `EventSource` throw, and fails the test even if the error is caught. Tests cannot replace these globals. ESLint rejects them in `src/`, and `test/no-network-apis.test.ts` fails on any reference to them, or to a Kotlin or Swift network API, outside the test setup, and on a URL in the app's code outside `src/domain/help-resources.ts` and `src/features/settings/labels.ts`.
- `src/domain/` and `src/data/` must keep 90 percent line and branch coverage (`pnpm test:coverage`). Each threshold applies once its folder contains code. There is no global threshold.

See [Testing](testing.md) for what to test.

## Commits

- Conventional Commits. Allowed types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `build`, `perf`, `security`.
- Imperative mood, English. Keep the header under 72 characters; commitlint enforces a hard limit of 100.
- One logical change per commit. All commits are signed.
- Messages must not contain emojis, `Co-Authored-By` trailers or tool attribution lines.

commitlint (`commitlint.config.mjs`) enforces these rules in the `commit-msg` hook and on pull request commits in CI.

## Git hooks

lefthook (`lefthook.yml`) runs on every commit:

- pre-commit: Prettier and ESLint on staged files plus a full typecheck, then gitleaks on staged changes. ESLint with type information takes about three seconds on a few files, and runs alongside the typecheck, which takes longer.
- commit-msg: commitlint.

## Branches

- `main` is always releasable. No direct pushes.
- Work happens on short-lived branches named `<type>/<short-description>`, using the commit types above (for example `feat/journal-entry`, `fix/streak-timezone`).

## Pull requests

- One topic per pull request, targeting `main`.
- Pull requests are merged by squash only. The pull request title becomes the commit message on `main`, so it follows the commit rules above.
- CI must pass. The required checks, by job name:
  - `checks`: typecheck, tests with coverage, lint, knip, format check, the docs check, and commitlint on the commits and the pull request title.
  - `kotlin`: ktlint, and the Kotlin JVM tests of the reminders, the filter and the video format.
  - `secrets`: gitleaks on the commits of the pull request.
  - `shellcheck`: the scripts in `scripts/`.
  - `audit` and `dependency-review`: advisories in production dependencies and in the dependencies the pull request adds.
  - `codeql (javascript-typescript)`, `codeql (actions)` and `codeql (java-kotlin)`: CodeQL on the code, the workflows and the Kotlin that the jvm-test projects compile.
- A pull request that touches native code or what its build is made from gets an `android` run of `native.yml`, which must pass before it is merged. [Release](release.md#native-builds) lists those paths. It is not a required check, since it runs only on the pull requests that touch them ([0052](../decisions/0052-android-build-on-pull-requests.md)).
- Architecture decisions come with a new file in `docs/decisions/`.
