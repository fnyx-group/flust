<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/readme/banner-still.svg">
  <img alt="flust" src="docs/readme/banner.svg">
</picture>

<h1 align="center">An app to quit porn, including AI-generated porn.</h1>

<p align="center">Version 1.0, for iPhone and Android. Not in the stores yet.</p>

## What it does

flust counts your clean days. An emergency screen helps you get through an urge. A lapse does not wipe your progress. A daily check-in and a journal help you keep going. See [Vision](docs/product/vision.md) and [Features](docs/product/features.md).

## Privacy

Everything flust records stays on the phone. It lives in a database encrypted with SQLCipher. The key is held by the Keychain on iOS and by the Android Keystore on Android. There is no account. There are no ads, no analytics and no tracking. Nothing you record is ever sent anywhere. See the [threat model](docs/security/threat-model.md).

flust makes no network call of its own. The content filter on Android forwards the DNS lookups it allows, and nothing else. It sends them encrypted to the Quad9 resolver. When Quad9 does not answer, as in France, it sends them to DNS.SB, then to Cloudflare. flust logs no query. Blocked lookups never leave the phone. What each resolver keeps is in [Content filter](docs/product/content-filter.md#resolver).

The Android build requests the `INTERNET` permission for the filter only. The rules are in [0033](docs/decisions/0033-android-filter-network-access.md) and [0041](docs/decisions/0041-filter-network-permissions.md). [`scripts/check-android-release.sh`](scripts/check-android-release.sh) checks them on an APK or a bundle.

## Status and roadmap

The code of version 1.0 is complete on Android and iOS. It is the first version meant for the App Store and Google Play. It is not there yet. The checks on real phones are not finished, and the Android filter waits for an independent security audit. What is left before a release is in [Release](docs/development/release.md).

- 0.1 is the base: the count of clean days, the emergency screen, the check-in, the journal and the app lock.
- 0.2 adds a content filter for pornographic sites and AI generators.
- 0.3 adds statistics, a discreet mode, encrypted backup and export, and a full list of help resources.
- 1.0 adds exercises for an urge, a trusted person, app blocking on the iPhone, short texts, Spanish and German.

An encrypted video journal is kept as an idea, not planned. Details by version are in [Features](docs/product/features.md).

## Build and test

flust is an Expo app written in TypeScript. It is built with pnpm. The [development docs](docs/development/setup.md) cover setup, development builds, tests and releases. The full documentation index is in [docs](docs/README.md).

## Contribute

To contribute, read [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

flust is licensed under the [Mozilla Public License 2.0](LICENSE).

## Website

More on [fnyx-group.org/flust](https://fnyx-group.org/en/flust/).
