# 0056 OpenSSL 3.5 LTS before 1.0

## Context

On Android, SQLCipher runs on the OpenSSL that expo-sqlite 58.0.18 pulls in, the Maven package `io.github.ronickg:openssl:3.3.2-1`, shipped as `libcrypto.so`. iOS uses Apple's CommonCrypto and is not affected.

Checked on 2026-12-02:

- OpenSSL 3.3 stopped getting security fixes on 9 April 2026. Version 3.3.2 also misses the fixes of 3.3.3 to 3.3.7, for 21 flaws, two of them rated high. By their titles, they concern TLS, certificates, file formats and algorithms that SQLCipher does not use. Flaws found since then are no longer listed for 3.3.
- The supported versions are 3.5 LTS, until 8 April 2030, 4.0 and 4.1. The newest 3.5 is 3.5.10, of 1 December 2026.
- The package has no 3.5. Its newest is 3.6.2, of a branch that is no longer supported either.
- Expo's main branch still uses 3.3.2. An open issue asks for 3.5 ([expo/expo#51975](https://github.com/expo/expo/issues/51975)).

## Decision

- flust 1.0 does not ship without OpenSSL 3.5 LTS on Android, in its newest fixed release when the version is frozen, 3.5.10 or later.
- The first choice is an expo-sqlite release that uses it.
- If there is none in time, flust builds 3.5 itself from the official source, after checking its signature, for the four ABIs and 16 KB pages, as a package laid out like the current one. A config plugin makes Gradle use it in place of `io.github.ronickg:openssl`. expo-sqlite is not forked.
- 3.6 is not used as a step in between, since it is out of support.
- The change is accepted once the release APK has passed these checks: `libcrypto.so` is the expected version for the four ABIs, the 64-bit ones are aligned for 16 KB pages, `PRAGMA cipher_provider_version` gives that version, and a database and a migration backup made with 3.3.2 open and are written to.

## Consequences

- The database format should not change: it depends on SQLCipher and its settings, not on the OpenSSL version. The last check above proves it.
- The declaration of flust's cryptology gives no exact release of OpenSSL. It says OpenSSL series 3, a long-term support version kept up to date with security fixes. It also asks ANSSI to confirm that updating a bundled cryptographic library, without changing an algorithm, mode or key size, needs no new declaration ([Release](../development/release.md#france-anssi-declaration)).
- With its own build, flust follows OpenSSL's advisories and ships the fixes itself, until expo-sqlite catches up.
- Versions before 1.0 may still ship 3.3.2. The [threat model](../security/threat-model.md#known-limitations) says so.
- The build on Android has not been tried yet. Dropping the algorithms that flust does not use is left for later.
