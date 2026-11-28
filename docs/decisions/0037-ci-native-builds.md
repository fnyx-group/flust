# 0037 Native builds and supply chain checks in CI

## Context

CI checked the JavaScript and the Kotlin JVM tests only. The production APK was built and checked by hand before a release, the iOS app had never been built, and the Swift code of `modules/flust-privacy` had never compiled. Secrets were scanned only by the pre-commit hook, which can be skipped, and nothing looked at the dependencies a pull request adds.

## Decision

- `.github/workflows/native.yml` builds the apps from the `production` variant. Native paths are the package manifests and lockfile, `app.json`, `app.config.ts`, `eas.json`, `plugins/`, `modules/`, the filter lists and their build step (`lists/`, `scripts/lists/`, `scripts/build-lists.ts`, since V0.2 lot 2), the third-party notices and their build step (`licenses/`, `scripts/licenses/`, `scripts/build-licenses.ts`, `scripts/update-licenses.sh` and the generated file, [0043](0043-third-party-licenses.md)), the release checks, the workflow itself and the shared build steps (`.github/actions/`).
  - `android-release` runs on every push to `main`, once a week, and on pull requests that change a native path. It builds the release APK and the bundle for the four ABIs, signed with the template's debug key, and runs `scripts/check-android-release.sh` on both ([0046](0046-android-bundle-and-upload-key.md)).
  - `ios-build` runs once a week only, not on pull requests or pushes: the macOS runner is the slowest. It is skipped on the other events and is not a required check. It runs `xcodebuild` for the simulator in Release, without signing, and `scripts/check-ios-release.sh`, which fails on a `CFBundleURLTypes` in the built `Info.plist` ([0035](0035-no-url-scheme-in-production.md)).
  - On pull requests, the Android build is skipped by a job condition fed by `native-paths`, not by a path filter on the workflow: a skipped job counts as passed for a required check, while a filtered workflow leaves it pending. `native-paths` is required as well, since the build is skipped when it fails.
  - They live in their own workflow so that editing a pull request's title, which reruns CI for commitlint, does not rebuild them.
- `.github/workflows/native-manual.yml`, "Native builds (manual)", runs the same builds by hand (`workflow_dispatch`) on any branch, whatever it changes. Its `platform` input is `android` (the default), `ios` or `both`.
  - Its jobs are named `android-release (manual)` and `ios-build (manual)`. Check runs count by name on the commit, and a skipped job counts as passed: a manual job named `android-release` and skipped by an `ios` run would pass for a pull request whose own build failed. Job names are static, since a skipped job shows its `name` expression unevaluated, which would leave a required check never reported.
  - Its concurrency group holds the platform and the ref, apart from the group of `native.yml`, so a manual run and a pull request, push or weekly run of the same branch never cancel each other.
- The build steps live once, in the composite actions `.github/actions/android-release` and `.github/actions/ios-build`, which share `.github/actions/setup-js`. Both workflows use them. The jobs keep their runner, timeout and permissions, and check out the repository, which the local actions need. Dependabot updates the actions pinned in them too.
- No build is uploaded as an artifact: the repository is public, and a debug-signed APK must not circulate.
- `ci.yml` adds:
  - `secrets`: gitleaks on the commits of a pull request, and on the full history on `main`. The gitleaks action needs a paid license for organizations, so the release binary is downloaded and checked against a SHA-256 written in the workflow.
  - `shellcheck` on `scripts/*.sh`.
  - `audit`: `pnpm audit --prod --audit-level moderate`. Production dependencies only, since the advisories on development tools are dismissed. An advisory is ignored only in `pnpm-workspace.yaml`, with its reason, and reviewed at each Expo update.
  - `dependency-review` on pull requests, failing on a new dependency with a moderate or worse advisory.
- `codeql.yml` runs CodeQL on the TypeScript and on the workflows, with the `security-extended` queries.
- Every job has a timeout and only the permissions it needs; actions are pinned by commit SHA.

## Consequences

- A change that breaks a production build, or adds a URL scheme, a permission or Google Play services code, fails before it is merged rather than at release time.
- A pull request that changes a native path waits for the Android build. Other pull requests do not, and none waits for the iOS build.
- A Swift or iOS configuration regression is caught by the weekly run or a manual run, not by the pull request. A pull request that changes `modules/`, `plugins/` or `app.json` gets a manual `ios` run before it is merged, and a release a manual `both` run on its commit ([Release](../development/release.md#native-builds-by-hand)).
- A native regression caused by a path missing from the list is only caught on `main` or by the weekly run. The list is in `native.yml`.
- `audit` can fail on a day a new advisory is published, without any change in the repository. It is then triaged: an update, or an ignore with its reason.
- Dependabot does not update the gitleaks binary: its version and hash are changed together by hand.
- The Maestro flows, reproducible builds and an SBOM are not in CI yet.
