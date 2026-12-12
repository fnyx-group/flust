# 0054 Encrypted backup and restore

## Context

The database can be read on one phone only, since its key never leaves it ([0011](0011-encrypted-sqlite-storage.md)). V0.3 adds an encrypted backup, the way to move the data to another phone. A backup leaves the phone, so whoever gets the file can try passphrases on it for as long as they want. Turning a passphrase into a key must therefore be slow and use a lot of memory.

Neither platform has such a function that suits flust. Android offers PBKDF2 with SHA-256 from API level 26 only, while flust supports 24, and PBKDF2 uses little memory. No Argon2 was found in Apple's CryptoKit or CommonCrypto. The OpenSSL of the Android build contains Argon2id, but iOS has no OpenSSL.

## Decision

- The key comes from a passphrase the person chooses, with Argon2id version 1.3: 64 MiB of memory, 3 passes, 4 lanes, a random 16-byte salt for each backup and a 256-bit key. This is the second recommended option of RFC 9106. The passphrase is normalized to Unicode NFC and encoded in UTF-8. Neither it nor the key is stored.
- Argon2 is the reference code of the Password Hashing Competition, `P-H-C/phc-winner-argon2` at commit `f57e61e19229e23c4445b85494dbf7c07de721cb`, in C, under CC0 1.0 or Apache 2.0. The same portable code is compiled into the app on both platforms. Tests check it against the test vectors of RFC 9106.
- libsodium is rejected: it is maintained, but ships many algorithms that flust does not use. A long code made by the app instead of a passphrase is rejected, since the person would have to keep it safe.
- The content is encrypted with AES-256-GCM in chunks of 64 KiB, each with a random 12-byte nonce and a 16-byte tag, with `javax.crypto` on Android and CryptoKit on iOS. Each chunk also authenticates the file's header, its number and whether it is the last one.
- The header, in clear, holds the format version and the salt. The version sets the Argon2 parameters. A file of an unknown version is refused before any derivation, so a hostile file cannot ask for more memory.
- A backup holds the person's data. If the video journal is built, videos are optional and off by default: they are added as stored, with their keys inside the encrypted content. `database-key` and `diagnostics-key` are never in it.
- Restoring is part of V0.3. The whole file is checked, to its last chunk, before anything in the app changes, and what is read before then is kept encrypted. A wrong passphrase, or a file that is damaged or cut short, is refused and leaves the current data as it is. Restored data is stored under the phone's own database key.

## Consequences

- A forgotten passphrase cannot be recovered, and the screen says so before the backup is made. A weak passphrase stays easier to guess, even with Argon2id.
- The declaration of flust's cryptology gets Argon2id, with the BLAKE2b hash it uses, and a bundled library on both platforms.
- The iPhone build no longer uses only Apple's algorithms. Apple then asks for the ANSSI receipt to distribute flust in France ([Release](../development/release.md#app-store-connect)).
- The reference code last changed in 2021. flust watches it for flaws, since no package manager will report them, and lists its license in the app ([0043](0043-third-party-licenses.md)).
- Changing the Argon2 parameters needs a new format version. Older versions stay readable.
- Still open: how long a derivation takes on slow phones, to measure before the feature is built, the minimum length of a passphrase, the exact records in a backup, and whether restoring replaces the current data or adds to it.
