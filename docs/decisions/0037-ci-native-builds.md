# 0037 Native builds and supply chain checks in CI

## Context

CI checked the JavaScript and the Kotlin JVM tests only. The production APK was built and checked by hand before a release, the iOS app had never been built, and the Swift code of `modules/flust-privacy` had never compiled. Secrets were scanned only by the pre-commit hook, which can be skipped, and nothing looked at the dependencies a pull request adds.

## Decision

- `.github/workflows/native.yml`, "Native builds", builds the apps from the `production` variant, by hand only (`workflow_dispatch`), on any branch. Since [0052](0052-android-build-on-pull-requests.md), the Android build also runs on the pull requests that touch native code. It never runs on pull requests, pushes or a schedule. Its `platform` input is `android` (the default), `ios` or `both`.
  - `android-release` builds the release APK and the bundle for the four ABIs, signed with the template's debug key, and runs `scripts/check-android-release.sh` on both ([0046](0046-android-bundle-and-upload-key.md)).
  - `ios-build` runs `xcodebuild` for the simulator in Release, without signing, and `scripts/check-ios-release.sh`, which fails on a `CFBundleURLTypes` in the built `Info.plist` ([0035](0035-no-url-scheme-in-production.md)).
  - A pull request that touches native code gets a manual `android` run on its branch before it is merged: `modules/`, `plugins/`, `app.json`, `app.config.ts`, the filter lists (`lists/` and their build step), the third-party notices (`licenses/` and their build step, [0043](0043-third-party-licenses.md)), the dependencies (`package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`), and the release checks and build steps themselves (`scripts/check-*-release.sh`, `.github/actions/`). Every release gets a manual `both` run on its commit ([Release](../development/release.md#native-builds)).
  - The builds take long, the iOS one on the slowest runner, and most pull requests do not touch native code. Run by hand, they cost nothing on the others, and no build is a required check.
  - Job names are static: a skipped job shows its `name` expression unevaluated.
  - The concurrency group holds the platform and the ref: a new run cancels the previous one of the same platform on the same branch only.
  - The build steps live in the composite actions `.github/actions/android-release` and `.github/actions/ios-build`, which share `.github/actions/setup-js`. The jobs keep their runner, timeout and permissions, and check out the repository, which the local actions need. Dependabot updates the actions pinned in them too.
  - No build is uploaded as an artifact: the repository is public, and a debug-signed APK must not circulate. The one artifact is a text file, the iOS third-party notices that `ios-build` generates ([0043](0043-third-party-licenses.md#update-2026-12-17-the-iphone)).
- `ci.yml` adds:
  - `secrets`: gitleaks on the commits of a pull request, and on the full history on `main`. The gitleaks action needs a paid license for organizations, so the release binary is downloaded and checked against a SHA-256 written in the workflow.
  - `shellcheck` on `scripts/*.sh`.
  - `audit`: `pnpm audit --prod --audit-level moderate`. Production dependencies only, since the advisories on development tools are dismissed. An advisory is ignored only in `pnpm-workspace.yaml`, with its reason, and reviewed at each Expo update.
  - `dependency-review` on pull requests, failing on a new dependency with a moderate or worse advisory.
- `codeql.yml` runs CodeQL on the TypeScript, on the workflows and on the Kotlin that the jvm-test projects compile, with the `security-extended` queries.
- Every job has a timeout and only the permissions it needs; actions are pinned by commit SHA.

## Consequences

- A change that breaks a production build, or adds a URL scheme, a permission or Google Play services code, fails before it is merged rather than at release time.
- No pull request waits for a native build, and `main` is not built on its own.
- A native regression is caught only by a manual run: the one its pull request gets, or the `both` run before a release. A pull request merged without its manual run can break a build unnoticed until then. A Swift regression is caught only by an `ios` or `both` run.
- A runner image change that breaks a build shows only at the next manual run, at the latest before a release.
- `audit` can fail on a day a new advisory is published, without any change in the repository. It is then triaged: an update, or an ignore with its reason.
- Dependabot does not update the gitleaks binary: its version and hash are changed together by hand.
- The Maestro flows, reproducible builds and an SBOM are not in CI yet. Since 23 December 2026, the flows run on an iOS simulator in the `ios-e2e` job of `native.yml`, on the same manual dispatch, and the job uploads its logs and screenshots when it fails ([0031](0031-end-to-end-tests.md#update-2026-12-23-the-flows-on-ios-in-ci)); the Android ones still run locally.

## Update, 2026-12-28: runs that a release can count on

- A new push cancels the run before it on a pull request only. On `main`, two merges in a row cancelled the runs of the first, and a release commit could be left without its own. The concurrency group of `ci.yml`, `codeql.yml` and `native.yml` now holds the commit outside pull requests, so a run started by hand is not cancelled either.
- Java 17 is the one of the runner image, through `.github/actions/java`, as `ios-e2e` already did: `actions/setup-java` downloaded the same version. An image without it fails the job and says so.
