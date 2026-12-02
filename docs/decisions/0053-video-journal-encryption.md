# 0053 Video journal encryption

## Context

V0.3 adds a video journal, stored encrypted on the device ([Features](../product/features.md#video-journal)). A video is too large to encrypt in one piece, must be playable from any point, and must be kept, encrypted, when a call or full storage stops the recording ([Scenarios](../product/scenarios.md#v03-video-journal)).

expo-camera 58.0.14 records to a clear file in the cache folder on both platforms. Encrypting that file afterwards leaves the video readable on the disk during the recording, and until the next launch after a crash. expo-video 58.0.14 lets another module feed it data on iOS (`VideoAssetTransportRegistry`), but nothing similar was found in its Android code.

## Decision

- A video is encrypted with AES-256-GCM in chunks of 64 KiB, by a native module of flust. The cipher comes from the operating system: `javax.crypto` on Android, CryptoKit on iOS. No cryptography library is added.
- Each chunk has its own 12-byte nonce, from the system's secure random generator, and a 16-byte tag. It is stored as the nonce, the encrypted bytes, then the tag.
- Each chunk also authenticates the format version, the video's random identifier, the chunk's number and whether it is the last one. A chunk that is changed, moved, or taken from another video is refused.
- Each video has its own random 256-bit key, stored in the video's row in the SQLCipher database, and nowhere else. The database key ([0011](0011-encrypted-sqlite-storage.md)) protects it. A key in the Keychain or the Keystore for the whole journal is rejected: it would be a second main key to create, lose, reset and clean up after a reinstall.
- The row and its key are saved before the recording starts. A recording cut short keeps the chunks that pass their check, and its row records that it was interrupted and how many chunks it has. Any other video without its last chunk is shown as damaged.
- Deleting a video deletes its row first, which overwrites its key (`PRAGMA secure_delete`, [0019](0019-journal-notes.md)), then its file. A file left without a row is deleted at the next launch.
- Recording uses flust's own recorder, which encrypts the video in memory, so clear video never reaches the disk: `AVAssetWriter` on iOS, the Media3 muxer on Android. It is tested on both platforms before any other part of the video journal is built. If it fails on one, this record is amended first.
- Playback decrypts in memory and writes no clear file: a resource loader of AVFoundation on iOS, a data source of Media3 ExoPlayer on Android. The Media3 version is chosen when the player is built; expo-video 58.0.14 uses 1.9.1.

## Consequences

- The declaration of flust's cryptology gets a new use of AES-256-GCM, and no new algorithm or library ([Release](../development/release.md#encryption-export)).
- A lost database key makes the videos unreadable, like the rest of the data.
- A migration backup of the database can hold the key of a video deleted later, encrypted like the rest, until the backup is deleted.
- flust maintains a recorder and a player in Swift and Kotlin, and the build gets the camera and microphone permissions, which the release check must expect.
- Media3 is not a cryptography library, but what it ships is checked for unused ciphers when its version is chosen.
- Still open: whether the encrypted files are left out of iOS device backups, and the limits on length and size.
