# 0053 Video journal encryption

## Context

V0.3 adds a video journal, stored encrypted on the device ([Features](../product/features.md#video-journal)). A video is too large to encrypt in one piece, must be playable from any point, and must be kept, encrypted, when a call or full storage stops the recording ([Scenarios](../product/scenarios.md#v03-video-journal)).

expo-camera 58.0.14 records to a clear file in the cache folder on both platforms. Encrypting that file afterwards leaves the video readable on the disk during the recording, and until the next launch after a crash. expo-video 58.0.14 lets another module feed it data on iOS (`VideoAssetTransportRegistry`), but nothing similar was found in its Android code.

This record was amended before the first code, when the Apple enrollment was still pending: Android comes first, and the points left open are closed.

## Decision

- A video is encrypted with AES-256-GCM in chunks of 64 KiB, by a native module of flust. The cipher comes from the operating system: `javax.crypto` on Android, CryptoKit on iOS. No cryptography library is added.
- Each chunk has its own 12-byte nonce, from the system's secure random generator, and a 16-byte tag. It is stored as the nonce, the encrypted bytes, then the tag. The file is its chunks and nothing else. Only the last chunk may be shorter, so chunk `n` starts at `n` times 65,564 bytes.
- Each chunk also authenticates the format version, the video's random identifier, the chunk's number and whether it is the last one. That is 26 bytes: the version (1), the identifier (16), the number in big endian (8), then 1 for the last chunk and 0 for any other. A chunk that is changed, moved, or taken from another video is refused. The vectors in `test/fixtures/video-format.tsv` fix the format for both platforms.
- Each video has its own random 256-bit key, stored in the video's row in the SQLCipher database, and nowhere else. The database key ([0011](0011-encrypted-sqlite-storage.md)) protects it. A key in the Keychain or the Keystore for the whole journal is rejected: it would be a second main key to create, lose, reset and clean up after a reinstall.
- The row and its key are saved before the recording starts. A recording cut short keeps the chunks that pass their check, and its row records that it was interrupted and how many chunks it has. Any other video without its last chunk is shown as damaged.
- At the launch after a crash, the chunks are checked in order. A last chunk at the end means that the video is whole. Otherwise the row records the good chunks, then the rest of the file is cut. A file with less than one full chunk has nothing to keep. A file whose first full chunk does not open is shown as damaged, never deleted by flust. A file that cannot be read is left as it is.
- Deleting a video deletes its row first, which overwrites its key (`PRAGMA secure_delete`, [0019](0019-journal-notes.md)), then its file. A file left without a row is deleted at the next launch, only once the database has opened.
- Erasing everything deletes the database and its copies, then the database key, then the video files.
- Recording uses flust's own recorder, which encrypts the video in memory, so clear video never reaches the disk: `AVAssetWriter` on iOS, the Media3 muxer on Android. Android is built first. On iOS, the recorder is tested before any other part of the video journal is built there. If it fails on a platform, this record is amended first.
- On Android, the recorder uses Camera2, `AudioRecord`, `MediaCodec` (H.264 and AAC) and the fragmented MP4 muxer of Media3, which writes to a channel. That channel encrypts. CameraX is the fallback: its recorder only writes to a file, a descriptor or the media store, so flust would give it its own video output.
- Playback decrypts in memory and writes no clear file: a resource loader of AVFoundation on iOS, a data source of Media3 ExoPlayer on Android. Media3 is 1.12.0: the fragmented muxer of 1.11.1 writes neither the time of a fragment nor an index, so a video could not be read from any point, while the one of 1.12.0-rc01 writes both. The branches of the recorder and the player may use 1.12.0-rc01. **They are merged into `main` only with the stable 1.12.0.**
- The player turns off Media3's diagnostics (`setUsePlatformDiagnostics(false)`), which Android may share with Google. The `WAKE_LOCK` permission that ExoPlayer adds is blocked.
- A video lasts at most 10 minutes: enough for a journal entry, about 195 MB at 720p and 2.6 Mbit/s. It takes at most 256 MiB, about 37 % more, which only stops an encoder that goes over its rate. Recording starts with at least 200 MiB free and stops under 100 MiB, so that the database can still write.
- The video files are left out of iOS device backups. The key of the database never reaches another phone, where the videos could not be read, and they would fill the backup. Android backs nothing up ([0011](0011-encrypted-sqlite-storage.md)).
- The person marks a video as a good day, for the emergency screen. flust never picks one. The player opens only once the app lock is passed, and starts without sound there ([Features](../product/features.md#video-from-a-good-day)).

## Consequences

- The declaration of flust's cryptology gets a new use of AES-256-GCM, and no new algorithm or library ([Release](../development/release.md#encryption-export)).
- A lost database key makes the videos unreadable, like the rest of the data.
- A migration backup of the database can hold the key of a video deleted later, encrypted like the rest, until the backup is deleted.
- flust maintains a recorder and a player in Swift and Kotlin, and the build gets the camera and microphone permissions, which the release check must expect.
- Media3 is not a cryptography library, but what it ships is checked for unused ciphers when its version is chosen.
- An iPhone restored from its own backup can have rows without files: such a video is shown as missing, and can be deleted.
- A power loss can take what was not yet forced to the storage, besides the chunk held in memory.
- The recorder and the player wait for Media3 1.12.0. The format and the storage do not.
