# 0052 Android build on pull requests

## Context

[0037](0037-ci-native-builds.md) ran the native builds by hand only, a pull request that touches native code getting a manual `android` run before it is merged. Pull requests #44 and #48 updated i18next and react-i18next without that run, and without new third-party notices. The release check of the bundle then failed on `main` from 27 November 2026, unnoticed until the next manual run. Once the notices were fixed, the build passed again.

## Decision

- The `android-release` job of `native.yml` also runs on every pull request that touches what the Android build ships or checks: `modules/`, `plugins/`, `app.json`, `app.config.ts`, the filter lists and their build step, the third-party notices and their build step, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, the release checks, `scripts/bundletool.sh`, `.github/actions/` and the workflow itself. Dependabot's pull requests are among them.
- `ios-build` stays manual: it needs the slowest runner, and the iPhone build is not released yet. On a pull request the `platform` input is empty, so the job checks the event as well as the input. Every release still gets a manual `both` run on its commit.
- The job is not a required check: a workflow filtered by path does not run on the other pull requests, where a required check would wait forever. Its result is read before merging.
- A test of the committed notices checks their npm versions against `pnpm-lock.yaml` on every pull request ([0043](0043-third-party-licenses.md)), so a failure like that of #44 shows in the `checks` job too.

## Consequences

- A native or dependency change shows its build result on the pull request, without anyone starting it.
- A run takes 21 to 28 minutes on a standard runner, free while the repository is public, and a new push cancels the run before it.
- A Swift regression is still caught only by an `ios` or `both` run.

## Update, 2026-12-28: missing paths

`assets/`, whose icons and strings go into the app, and the `.awk` scripts of the release check start the build too. `scripts/native-paths.test.ts` fails when a script that the build runs, or a file that `app.json` names, starts none.
