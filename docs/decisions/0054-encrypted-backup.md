# 0054 Encrypted backup and restore

## Context

The database can be read on one phone only, since its key never leaves it ([0011](0011-encrypted-sqlite-storage.md)). V0.3 adds an encrypted backup, the way to move the data to another phone. A backup leaves the phone, so whoever gets the file can try passphrases on it for as long as they want. Turning a passphrase into a key must therefore be slow and use a lot of memory.

Neither platform has such a function that suits flust. Android offers PBKDF2 with SHA-256 from API level 26 only, while flust supports 24, and PBKDF2 uses little memory. No Argon2 was found in Apple's CryptoKit or CommonCrypto. The OpenSSL of the Android build contains Argon2id, but iOS has no OpenSSL.

## Decision

- The key comes from a passphrase the person chooses, with Argon2id version 1.3: 64 MiB of memory, 3 passes, 4 lanes, a random 16-byte salt for each backup and a 256-bit key. This is the second recommended option of RFC 9106. The passphrase is normalized to Unicode NFC and encoded in UTF-8 by the native code, which clears these bytes after the derivation. Neither the passphrase nor the key is stored, and the key never reaches JavaScript. Some copies cannot be cleared: the passphrase as a string, in JavaScript and in Kotlin, and the copy of the key that `javax.crypto` keeps.
- On Android, Argon2id is OpenSSL's, from the build that flust already ships for SQLCipher ([0058](0058-openssl-build.md)). A small library of flust, `libflustargon2id.so` in `modules/flust-backup`, calls it through `EVP_KDF` and links to the same `libcrypto.so`: the app gets no new algorithm and no code copied from elsewhere. It derives on one thread, since more threads need OpenSSL's thread pool, which the app does not start. iOS has no OpenSSL, so its source of Argon2id is chosen when the backup comes to iOS, and must give the keys of the vectors.
- The reference code of the Password Hashing Competition, `P-H-C/phc-winner-argon2`, compiled into the app on both platforms, was chosen first. It is not needed on Android, and it last changed in 2021.
- libsodium is rejected: it is maintained, but ships many algorithms that flust does not use. A long code made by the app instead of a passphrase is rejected, since the person would have to keep it safe.
- The content is encrypted with AES-256-GCM in chunks of 64 KiB, each with a random 12-byte nonce and a 16-byte tag, with `javax.crypto` on Android and CryptoKit on iOS. Each chunk also authenticates the file's header, its number and whether it is the last one.
- The header, in clear, is 17 bytes: the format version on one byte, then the salt. The version sets the Argon2 parameters. Each chunk is its nonce, its encrypted content and its tag, and only the last one may be shorter. What a chunk authenticates besides its content is 26 bytes: the header, the chunk's number in big endian over 8 bytes, then 1 for the last chunk and 0 for any other.
- Opening a file checks, in this order: a version flust does not know, then a length that no backup can have, more than 1 GiB of content included, then every chunk. The first two are refused before any derivation, so a hostile file cannot ask for more memory or time. A wrong passphrase and a damaged file both fail on the first chunk, and cannot be told apart. The vectors in `test/fixtures/backup-format.tsv`, computed with Node's crypto, fix the format and the keys for both platforms.
- A backup holds the person's data. If the video journal is built, videos are optional and off by default: they are added as stored, with their keys inside the encrypted content. `database-key` and `diagnostics-key` are never in it.
- Restoring is part of V0.3. The whole file is checked, to its last chunk, before anything in the app changes. Nothing is handed on before then, and the content of the chunks already opened is cleared when a later one fails. A wrong passphrase, or a file that is damaged or cut short, is refused and leaves the current data as it is. Restored data is stored under the phone's own database key.
- A passphrase has at least 12 characters, counted as code points after NFC, and the screen suggests several words. The screen checks the length; the format only refuses an empty passphrase. Restoring replaces all the current data, after a warning and a confirmation. It is offered on the welcome screen of the onboarding and in the settings. Decided on 6 December 2026.

## Consequences

- A forgotten passphrase cannot be recovered, and the screen says so before the backup is made. A weak passphrase stays easier to guess, even with Argon2id.
- The declaration of flust's cryptology gets Argon2id, with the BLAKE2b hash it uses. On Android it was already in the shipped `libcrypto.so`, but never called. On iOS it needs a bundled library.
- The iPhone build no longer uses only Apple's algorithms. Apple then asks for the ANSSI receipt to distribute flust in France ([Release](../development/release.md#app-store-connect)).
- On Android, Argon2id gets OpenSSL's fixes with the rest of it ([0058](0058-openssl-build.md)). A new OpenSSL or NDK must pass `scripts/argon2-check.sh` on a device, which checks the vectors and times a derivation.
- Changing the Argon2 parameters needs a new format version. Older versions stay readable.
- Measured on 6 December 2026, on an x86_64 emulator with Android 17: over two runs of five derivations, one took 155 to 510 ms on one thread, and 73 to 400 ms on four. In the development build, sealing 200 KB took 2.6 s, as the first call after the app started, and opening it 0.6 s.
- Measured on 12 December 2026, on the Xiaomi Poco F4 of the field tests (22021211RG, Android 14, arm64-v8a): the three vectors pass, and five derivations took 204 to 228 ms on one thread, and 287 to 336 ms on four. On this phone four threads are slower than one, and flust derives on one.
- Still open: the time on a low-end phone, if one can be found, then the exact records in a backup.
