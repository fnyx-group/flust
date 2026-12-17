# 0062 Argon2id on iOS

## Context

The backup derives its key with Argon2id version 1.3, 64 MiB of memory, 3 passes and 4 lanes ([0054](0054-encrypted-backup.md)). On Android it is OpenSSL's, from the build that flust ships for SQLCipher ([0058](0058-openssl-build.md)). 0054 left the source on iOS to choose when the backup comes to iOS, with one condition: it must give the keys of the vectors of `test/fixtures/backup-format.tsv`, the same as Android, so that a backup made on one platform opens on the other.

iOS has no Argon2. Neither CryptoKit, iOS 26 included, which added ML-KEM, ML-DSA and SHA-3, nor CommonCrypto offer it, and iOS has no OpenSSL. The code must therefore ship in the app.

## Decision

### The source

- Argon2id on iOS is the reference C code of the Password Hashing Competition, [`P-H-C/phc-winner-argon2`](https://github.com/P-H-C/phc-winner-argon2), written by Daniel Dinu and Dmitry Khovratovich, two of the authors of RFC 9106, with Jean-Philippe Aumasson and Samuel Neves. It is pinned at commit `f57e61e19229e23c4445b85494dbf7c07de721cb`, of 25 June 2021, the latest. Its last tag is `20190702`, and the 27 commits after it change only comments, the README, license URLs, Windows and MinGW guards, the Makefile, a Swift package file and genkat.
- It is dual licensed, CC0-1.0 or Apache-2.0 at the user's option, and both are in `scripts/licenses/allowed.ts`. Its `LICENSE` file is copied with it.

### The copy

- The files are copied unchanged into `modules/flust-backup/ios/argon2/`: `include/argon2.h`, `src/argon2.c`, `core.c`, `core.h`, `encoding.c`, `encoding.h`, `ref.c`, `thread.c`, `thread.h`, `blake2/blake2-impl.h`, `blake2.h`, `blake2b.c`, `blamka-round-ref.h`, and `LICENSE`. Left out: `opt.c` and `blamka-round-opt.h`, which are for x86 vector instructions only, SSE2 to AVX-512, and the tools, tests and benchmarks.
- The SHA-256 of each copied file is pinned in the repository, and a test of `pnpm test` fails when a file differs, is missing or is not on the list. A script fetches the files of a given commit to change version. The copy changes only through a reviewed pull request.

### The build and the call

- The files are built with `ARGON2_NO_THREADS`, and with `include/` on the header search path, since `blake2.h` includes `<argon2.h>`: the derivation runs on one thread, with 4 lanes, as on Android.
- A small C function of flust in `modules/flust-backup/ios` gives the contract of Android's `flust_argon2id`, with the same signature, so that the Swift code and the check share it. It calls `argon2_ctx` with the version set to `ARGON2_VERSION_13` (`0x13`) in the context, rather than `argon2id_hash_raw`, which takes the library's default `ARGON2_VERSION_NUMBER`, so that a later default never changes a key. It passes the secret and the associated data as Android's does.
- The library's internal memory, the 64 MiB, is wiped before it is freed, which the reference code does by default (`FLAG_clear_internal_memory`). As 0054 says, the native code clears the passphrase bytes after the derivation, and the key never reaches JavaScript. On iOS, the copies that cannot be cleared are the passphrase as a string, in JavaScript and in Swift, and the copy of the key that CryptoKit keeps.

### Checks

- On Android, `modules/flust-backup/check/argon2id_check.c` checks three vectors on a device, through `scripts/argon2-check.sh`, not in CI: the Argon2id vector of RFC 9106, section 5.3, the one without a password, and the first backup key of the format vectors.
- The `checks` job of CI compiles the copied files and the function with the host C compiler, on Linux, and runs the same three vectors. That check is reused if it fits, with the function of iOS in place of OpenSSL's.
- The `ios-build` job of the native builds, which runs by hand ([Release](../development/release.md#native-builds)), compiles the same files with Apple's clang.
- Running the vectors on an iOS simulator waits for an XCTest job, still to decide. The time of a derivation on a real iPhone is a manual check.

### Following upstream

- No release is expected upstream. A weekly CI job, like `openssl.yml` ([0058](0058-openssl-build.md)), which comes with the copy, fails when the default branch of `P-H-C/phc-winner-argon2` moves past the pinned commit, when GitHub lists a security advisory for the repository, or when OSV ([osv.dev](https://osv.dev)) lists a vulnerability for the pinned commit. The CVE list is checked for the reference code before each release.
- A flaw is handled as 0058 handles a flaw of OpenSSL. Rated high or critical, the work starts the same day, and the fix ships in the next few days. Rated lower, it is read within a week, and the fix ships in the next release, or sooner if it touches the derivation that the backup uses.
- If a maintained source of Argon2id with 4 lanes appears on iOS, for example in CryptoKit, the copy can go, as long as that source gives the same keys.

### Rejected

- OpenSSL 3.5 built for iOS, with the same C code as Android: one implementation on both platforms, but it needs a reproducible build on macOS, in CI and on EAS, with device and simulator slices, adds about 4 MB, and leaves most of libcrypto unused, for one function.
- libsodium: its `crypto_pwhash` fixes the parallelism to 1 lane, so it cannot give the keys of version 1 without a new format version.
- A Swift package that wraps the reference code: a dependency, and a wrapper, around the same code.
- Upstream's own `Package.swift`, pinned at the commit: a Swift Package Manager dependency next to CocoaPods, fetched at build time, without the hash of each file or `ARGON2_NO_THREADS`.
- PBKDF2 from CommonCrypto: the format fixes Argon2id, and PBKDF2 is not memory hard.

Decided on 17 December 2026. The copy, the function, the hash test, the vector check, the weekly job, the notices and a release step that checks the CVE list come with the backup on iOS.

## Consequences

- The app holds two implementations of Argon2id, one per platform, held together by the same vectors.
- From the version that brings the backup to iOS, the iPhone build ships cryptographic code that is not Apple's. App Store Connect's case of an algorithm not provided by the system then applies ([Release](../development/release.md#app-store-connect)), and the encryption export list names this source ([Release](../development/release.md#encryption-export)).
- The association checks whether its ANSSI declaration of 2 December 2026 names the iOS source of Argon2id, and completes it if needed ([Release](../development/release.md#france-anssi-declaration)).
- The Licenses screen must list the reference code, at its pinned commit, with its `LICENSE`, as code compiled into flust's own `FlustBackup` pod. The copy therefore needs an entry of its own in the iOS notices, as `licenses/native.json` gives one to code compiled into a `.so` on Android, and a check that fails when the copy has no entry ([0043](0043-third-party-licenses.md)). Both come with the copy.
- The copy is maintained by flust: its fixes reach phones only with an update of the app, and only when someone copies them.
