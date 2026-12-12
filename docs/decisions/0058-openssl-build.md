# 0058 OpenSSL built from source

## Context

[0056](0056-openssl-3-5-lts.md) asks for OpenSSL 3.5 LTS on Android before 1.0, through expo-sqlite if it can, or else through a build of our own.

Checked on 2026-12-02:

- expo-sqlite still declares `io.github.ronickg:openssl:3.3.2-1`, on Expo's main branch as on the branch of SDK 58. The issue ([expo/expo#51975](https://github.com/expo/expo/issues/51975)) has no answer from a maintainer.
- The newest 3.5 is 3.5.10. OpenSSL fixes 3.5 until 8 April 2030.
- Android is built on the maintainer's machine only. `eas.json` also allowed an Android build on EAS, whose servers would need the NDK, make and the source of OpenSSL.

## Decision

### The build

- flust builds OpenSSL itself, on demand. Git holds the recipe and the expected hashes (`scripts/openssl.sh`), never the binary. `scripts/build-openssl.sh` writes the package to `.openssl/`, which Git ignores.
- The source is the official release. Its SHA-256 is checked on every build. Its PGP signature is checked when a version is chosen, against the primary key that openssl-library.org publishes.
- The package holds `libcrypto` only, for the four ABIs, aligned for 16 KB pages. SQLCipher uses nothing from `libssl`. The headers are kept per ABI, since `configuration.h` differs.
- The package must have the pinned SHA-256, which only works if every build gives the same bytes. The NDK is pinned to React Native's, the date is fixed, and nothing of the caller's environment reaches the compiler.
- In every variant, a config plugin makes Gradle use this package in place of expo-sqlite's. Gradle stops when the package is missing, when its hash differs, or when anything from `io.github.ronickg` is still there.
- The release check reads the version and the build ID of `libcrypto.so` for each ABI, and fails on any other. The build ID is a hash of the library that stays the same when Gradle strips it.
- The error report gives what SQLCipher says it runs on ([0029](0029-local-error-log.md)).
- The backup's Argon2id calls the same `libcrypto.so` directly, through the same package, from `modules/flust-backup` ([0054](0054-encrypted-backup.md)). The APK still holds one OpenSSL.

### EAS

- EAS builds iOS only, and refuses Android with every profile. `app.config.ts` throws when it sees the variable that each profile of `eas.json` sets for Android, which the EAS CLI reads before it uploads anything, and on an EAS server that builds Android. The message points to the local build.

### Following OpenSSL

- A weekly CI job (`openssl.yml`) fails when a newer 3.5 is out.
- When a release fixes a flaw rated high or critical, the work starts the same day, and the fix ships in the next few days.
- For a lower rating, the advisory is read within a week. The fix ships in the next release, or sooner if it touches what SQLCipher or the backup use.
- What replaces 3.5 is chosen by April 2029, one year before its support ends. The weekly job fails from 1 April 2029 until then.
- When expo-sqlite ships a supported OpenSSL, this build can go. A test fails when expo-sqlite changes the dependency.

## Consequences

- A first build takes about one minute more. It needs make, perl, zip and the pinned NDK, and gpg to change version.
- A new NDK in React Native changes the hashes: a test fails until they are recorded again.
- GitHub turns off a scheduled workflow after 60 days without activity in the repository, and emails a failure to the last person who edited its schedule.
- CI builds the package on every Android run, without a cache, so it also checks that another machine gives the same bytes.
- `libcrypto.so` grows by 0.5 to 1.2 MB, depending on the ABI.
- Tried on 2 December 2026, on an x86_64 emulator with Android 16 and 4 KB pages: the new release installed over the 0.2.0 field APK, which ships 3.3.2, opens its data and saves a new note. A 3.3.2 database put at the backup's name, with the database itself overwritten, is restored and written to. The report reads OpenSSL 3.5.10.
- Not tried yet: an ARM phone and a device with 16 KB pages.
