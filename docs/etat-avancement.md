# State of work

Handoff between work sessions. Written on 2026-12-06.

## Branch and status

- Branch `main`, even with `origin/main` at `d82725c`. Only `main` exists, on GitHub and locally.
- Nothing is uncommitted apart from this file, which is not tracked.
- CI and CodeQL pass on `d82725c` (`gh run list --branch main`).
- No open pull request and no open Dependabot alert.

## Workstream: the video journal of V0.3

Six pull requests, in this order. The rules are in [0053](decisions/0053-video-journal-encryption.md) and [Features](product/features.md).

1. `feat/video-format`: merged (`1619126`, #62).
2. `feat/video-storage`: merged (`d82725c`, #63). It holds the storage, the erase, the erase marker, the launch cleanup, the release check fix for `readelf`, the safe mode text "Your data was not opened" and what an erase keeps of the filter.
3. `feat/video-recorder`: next, not started. It must set `stopRecorder` and `stopPlayer` in `StorageDeps` and recover the rows still recording at launch (0053, the list after "Their pull requests must complete it").
4. `feat/video-player`.
5. `feat/video-journal`, the screens.
6. A video from a good day on the emergency screen, with its own migration for the mark.

Media3 1.12.0 stable is not out: the latest is 1.12.0-rc01 (Google Maven, checked on 2026-12-06). Pull requests 3 and 4 may use the rc01 on their branches and are merged only with the stable 1.12.0 (0053).

Also merged during this session: the dependency update (`353e6ac`, #66). Dependabot closed #64 and #65 after it.

## Decisions of this session

- "Tout effacer" keeps the Android filter on with its YouTube level, so that erasing is not a way around the delay to turn it off. Exceptions added by the person, once flust offers them, will be erased. Written in [Features](product/features.md), "Tout effacer". Today the app never writes exceptions: turning the filter on rewrites its settings without any (`modules/flust-filter/.../FilterSettingsFile.kt`, `turnOn`).
- Dependabot alert 6 (minimatch, GHSA-c859-jr93-m5j4) was dismissed as not used: minimatch 10 comes only from `@expo/fingerprint` 0.22.0, which does not call `escape()`. `pnpm audit` already ignores it, with the reason in `pnpm-workspace.yaml`. Check again at each Expo update.
- Left out of #66 on purpose: @types/node 26, ESLint 10 and TypeScript 7 (excluded in `.github/dependabot.yml`), pnpm 12.26 (`packageManager` stays 12.18 until the local pnpm changes too), the Kotlin JVM test plugin 2.2.0.

## Verified, and what still needs checking

Verified:

- The "Erase cut short" section of [the manual checklist](development/manual-checklist.md#erase-cut-short), steps 1 to 4, on the API 37 emulator with the development build of #63: alarms and marker kept right after the kill, then no alarm and the onboarding after the launch.
- #63 rebased on #66: typecheck, lint, knip, Prettier, `check:docs` and Jest (2186 tests) locally, then every CI check including `android-release`.
- #66: the production release APK built locally and passed `scripts/check-android-release.sh`.
- The warnings "configured linking in multiple places" and "multiple navigation containers" in development come from the two roots of [0048](decisions/0048-router-per-root.md): reproduced on `main` before #63 with a font size change alone.

Not verified:

- The app has not run on a phone or an emulator with the dependencies of #66. A development build is needed first (below).
- iOS: `ios-build` is skipped in CI, and iOS has no erase marker yet (0053).

## Open points

- A reset does not wait for a database that is still opening (0053, known limit; `src/data/storage-service.ts`). Not tested.
- The `readelf` failure of the release check was never reproduced locally. The fix is on `main`; watch `android-release` on the next pull requests.

## Pitfalls

- `android/` now holds a production prebuild. Before using the development build again: `APP_VARIANT=development pnpm expo prebuild --platform android --clean`, `(cd android && APP_VARIANT=development ./gradlew installDebug)`, then `git checkout package.json`. An older development APK without `flust-video` shows "data can't be opened" and cannot erase.
- In this session's shell, `$HOME` is the distrobox home: do not set `ANDROID_HOME` to `~/Android/Sdk`, keep the value already set, or Gradle reports "SDK location not found".
- Gradle can stop with `OutOfMemoryError: Metaspace` after several builds: `./gradlew --stop`, then build again.
- To kill flust during an erase, `am crash` comes too late on the emulator. Use the watcher of the manual checklist (`kill -9` from `run-as`), which keeps the alarms; `am force-stop` cancels them.
- `gh pr checks` has no `--json`: use `gh pr view <n> --json statusCheckRollup`.
- `git log --show-signature` shows `N` or `E` locally because `gpg.ssh.allowedSignersFile` is not set. Check with `gh api repos/fnyx-group/flust/commits/<sha> --jq .commit.verification`.
- The `main` ruleset requires a branch up to date with `main` and a linear history: a pull request opened before another merge must be rebased, then pushed with `--force-with-lease`.
- `expo install --fix` writes exact versions: put the `~` or `^` back by hand.
- Maestro 2.12.1 is in `tools/maestro-2.12.1` of the distrobox home. The flows are in `e2e/maestro/`.

## Read first, in order

1. [CONTRIBUTING.md](../CONTRIBUTING.md) and [AGENTS.md](../AGENTS.md).
2. [0053](decisions/0053-video-journal-encryption.md), especially the recorder, Media3 and the list of what the recorder must complete.
3. [0048](decisions/0048-router-per-root.md), since Android can mount the app twice.
4. [Threat model](security/threat-model.md).
5. `git show --stat d82725c`.

## Next action

Write the plan of `feat/video-recorder` on Media3 1.12.0-rc01 and have it validated before any code: Camera2, `AudioRecord`, `MediaCodec` and the fragmented MP4 muxer writing to an encrypting channel (0053). Check the licenses of the Media3 artifacts and that they ship no unused cipher. The camera and microphone permissions need explicit approval and an update of the release check.
