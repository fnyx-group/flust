# Contributing to flust

Thanks for helping. flust helps people quit pornography, so its first rule is privacy: everything a user records stays on the phone, encrypted. Read the [threat model](docs/security/threat-model.md) before touching storage, the filter or anything that could leave the device.

To report a vulnerability, do not open an issue: see [SECURITY.md](SECURITY.md).

## Setup

Node 24 or later, pnpm 12 and gitleaks, then:

    pnpm install
    pnpm lefthook install

Native code needs a development build, not Expo Go. The details are in [Setup](docs/development/setup.md).

## Before a pull request

These must pass, as CI runs them:

    pnpm typecheck
    pnpm test:coverage
    pnpm lint
    pnpm knip
    pnpm format:check
    pnpm check:docs

A change to Kotlin also runs `KTLINT=<jar> scripts/ktlint.sh` and the JVM tests of `modules/*/jvm-test`, `plugins/jvm-test` and `patches/jvm-test`. A change to native code, the filter lists, the third-party notices or the dependencies also gets the Android release build of `native.yml`, which runs on the pull request and must pass ([Release](docs/development/release.md#native-builds)).

## Rules

- No network call outside the Android content filter, no telemetry, crash reporter, analytics or SDK that sends data off the device ([0033](docs/decisions/0033-android-filter-network-access.md)). Sensitive data is encrypted at rest with the Keychain or the Android Keystore. No secret, key or token in the repository.
- A new dependency is justified, maintained and minimal, an official Expo module when one fits, and added with `pnpm expo install`, never `pnpm add`. An npm update regenerates the third-party notices of both platforms, with `scripts/update-licenses.sh` for Android and `scripts/update-ios-licenses.sh` for iOS, whose file can also come from the `ios-licenses` artifact of the iOS build ([Release](docs/development/release.md#local-ios-build)).
- `ios/` and `android/` are generated: native behavior is set in `app.json`, `app.config.ts` and the config plugins of `plugins/`.
- Code style, layers, lint rules and tests: [Conventions](docs/development/conventions.md) and [Testing](docs/development/testing.md). Business logic and sensitive code are tested next to the code (`foo.ts`, `foo.test.ts`), and every fixed bug gets a test that reproduces it. No snapshot tests.
- Comments and docs are in English. A comment says why, not what: no commented-out code, banner comments or emojis. Docs live in `docs/`, with kebab-case names. Product behavior follows [docs/product](docs/product/vision.md), visuals the [design system](docs/design/design-system.md), and every significant architecture decision gets a file in [docs/decisions](docs/README.md#decisions), `NNNN-short-title.md`, with its context, decision and consequences.
- User-facing text goes through i18n, in French, English, Spanish and German, and avoids the signs that `pnpm check:docs` rejects ([Conventions](docs/development/conventions.md#text)).

## Commits and pull requests

- A short-lived branch per change, named `<type>/<short-description>`, such as `fix/streak-timezone`. Never push to `main`.
- Conventional Commits in English, imperative mood, subject under 72 characters: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `build`, `perf`, `security`. One logical change per commit, every commit signed, no emojis and no attribution trailers.
- One topic per pull request, merged by squash: its title becomes the commit on `main` and follows the same rules.

The full list of required checks is in [Conventions](docs/development/conventions.md#pull-requests).
