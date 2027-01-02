# AGENTS.md

The rules for any change, its checks, commits and pull requests are in [CONTRIBUTING.md](CONTRIBUTING.md): read it first and follow it, with the guides it links to. This file only adds what helps find your way in the code.

## Project

flust is a privacy-first mobile app (iOS and Android) to quit pornography and track recovery.
All user data stays on the device, encrypted. No accounts, no ads, no analytics, no third-party trackers.

## Stack

- Expo SDK 58, React Native, TypeScript (strict), Expo Router
- pnpm
- Native modules in Swift and Kotlin: local reminders on Android, screen privacy and the lock wait clock, the Android content filter, a local VPN that filters DNS, and the iOS one, Screen Time in Swift (`modules/flust-filter`, [Content filter](docs/product/content-filter.md), [0057](docs/decisions/0057-ios-content-filter.md)), which also blocks the apps the person chooses ([0071](docs/decisions/0071-block-apps-on-iphone.md)) and can keep apps from being deleted ([0077](docs/decisions/0077-keep-apps-on-iphone.md)), the erase marker on Android and iOS (`modules/flust-video`, [0053](docs/decisions/0053-video-journal-encryption.md)), and the encrypted backup format on Android and iOS, with Argon2id from OpenSSL through a small C library on Android, and on iOS from the reference C code of the Password Hashing Competition copied into `modules/flust-backup/ios/argon2` with CryptoKit's AES-GCM, and the system's "save as" and "open" dialogs of the backup and the readable export, on Android and iOS (`modules/flust-backup`, [0054](docs/decisions/0054-encrypted-backup.md), [0055](docs/decisions/0055-readable-export.md), [0062](docs/decisions/0062-ios-argon2id.md))

## Layout

    src/app/        routes only: every file is a screen, `_layout.tsx` defines navigators
    src/features/   screens and hooks, one folder per feature, and shared
    src/domain/     pure logic: streaks, ranks, dates
    src/data/       storage and crypto
    src/ui/         shared components and theme
    src/lib/        shared infrastructure such as i18n
    modules/        native code, with JVM tests in modules/*/jvm-test and XCTest tests in modules/*/ios/Tests
    plugins/        Expo config plugins
    scripts/        build, release and check scripts
    lists/          the filter's block lists and their sources
    assets/         brand and images
    docs/           architecture, security, decisions, development guides
    docs/product/   vision, features, ranks, relapse, scenarios
    docs/design/    design system and screen mockups

## Commands

    pnpm dev                          # dev server for the development build
    pnpm expo install <pkg>           # add a dependency with the SDK-compatible version
    pnpm expo install --fix           # fix incompatible versions
    pnpm expo install <pkg> -- -D     # add a dev dependency
    pnpm format                       # format with Prettier
    pnpm dlx expo-doctor              # diagnose dependencies and config

The checks every change must pass are listed in [CONTRIBUTING.md](CONTRIBUTING.md#before-a-pull-request).

## Expo

- Expo APIs change between SDK releases. Use the docs matching the installed version:
  https://docs.expo.dev/versions/v58.0.0/ and the index at https://docs.expo.dev/llms.txt
- Run the app in a development build (`pnpm dev`), not Expo Go: native code and libraries with native modules need it.
