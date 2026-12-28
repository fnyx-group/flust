# 0053 Video journal encryption

## Context

In December 2026, after the format and the storage were built, the video journal was taken off the roadmap and kept as an idea ([Features](../product/features.md#video-journal)). The recorder and the player are not built. Since 28 December 2026, the code of the format and of the storage is no longer in the app either: only the erase marker and an empty table stay ([update](#update-2026-12-28-the-video-code-is-removed)). This record still holds if the journal comes back.

The video journal stores videos encrypted on the device. A video is too large to encrypt in one piece, must be playable from any point, and must be kept, encrypted, when a call or full storage stops the recording ([Scenarios](../product/scenarios.md#video-journal-idea)).

expo-camera 58.0.14 records to a clear file in the cache folder on both platforms. Encrypting that file afterwards leaves the video readable on the disk during the recording, and until the next launch after a crash. expo-video 58.0.14 lets another module feed it data on iOS (`VideoAssetTransportRegistry`), but nothing similar was found in its Android code.

This record was amended before the first code, when the Apple enrollment was still pending: Android comes first, and the points left open are closed.

## Decision

- A video is encrypted with AES-256-GCM in chunks of 64 KiB, by a native module of flust. The cipher comes from the operating system: `javax.crypto` on Android, CryptoKit on iOS. No cryptography library is added.
- Each chunk has its own 12-byte nonce, from the system's secure random generator, and a 16-byte tag. It is stored as the nonce, the encrypted bytes, then the tag. The file is its chunks and nothing else. Only the last chunk may be shorter, so chunk `n` starts at `n` times 65,564 bytes.
- Each chunk also authenticates the format version, the video's random identifier, the chunk's number and whether it is the last one. That is 26 bytes: the version (1), the identifier (16), the number in big endian (8), then 1 for the last chunk and 0 for any other. A chunk that is changed, moved, or taken from another video is refused. The vectors in `test/fixtures/video-format.tsv` fix the format for both platforms.
- The format version of each video is kept in its row, in `format_version`, and nowhere else. New videos get the current version. Any other video is read with the version of its row, so a newer format never changes how an older video is read. A version flust does not know is refused when the video is opened or recovered, and when its state would change. Such a video is still listed, and is never shown as damaged.
- Each video has its own random 256-bit key, stored in the video's row in the SQLCipher database, and nowhere else. The database key ([0011](0011-encrypted-sqlite-storage.md)) protects it. A key in the Keychain or the Keystore for the whole journal is rejected: it would be a second main key to create, lose, reset and clean up after a reinstall.
- A row has one of five states: recording, complete, interrupted, damaged or missing. The number of good chunks is required for an interrupted video, and empty for any other.
- The row and its key are saved before the recording starts. A recording cut short keeps the chunks that pass their check, and its row records that it was interrupted and how many chunks it has. Any other video without its last chunk is shown as damaged.
- At the launch after a crash, the chunks are checked in order. A last chunk at the end means that the video is whole. Otherwise the row records the good chunks, then the rest of the file is cut. A file with less than one full chunk has nothing to keep. A file whose first full chunk does not open is shown as damaged, never deleted by flust. A file that cannot be read is left as it is.
- Deleting a video deletes its row first, which overwrites its key (`PRAGMA secure_delete`, [0019](0019-journal-notes.md)), then its file. A file left without a row is deleted at the next launch, only once the database has opened.
- Once per process, at the first open of the database that succeeds, flust compares the video files with every row, including the rows it cannot read. A file without a row is deleted. A row without its file is marked as missing, even one still recording, unless its format version is unknown: a newer flust may keep its file elsewhere, so the row does not change. A row still recording with its file is left for the recovery. If the files or the rows cannot be read, nothing changes. A database that fails to open never leads to a deleted video. Android can mount the app again in the same process ([0048](0048-router-per-root.md)): a second cleanup there could mark a recording that has its row, but not its file yet, as missing.
- Erasing everything stops the recorder and the player, closes the database, deletes it and its copies, then the database key, then the video files. A step that fails never keeps the next ones from running. If the database, a copy, the key or a video file stays, the erase has failed.
- If the recorder or the player does not stop within 3 seconds, or fails to stop, flust erases anyway, in the same order. A file written after that can never be read, since its key is gone. flust then tries to stop them and to delete the video files once more. After a failed erase, flust says so and offers to try again. A restart also finishes it, through the erase marker. The launch cleanup deletes any file written later.
- One erase runs per process. Android can mount the app again during it, so a second gate waits for that erase and shows how it ends, whether the marker is written yet or not. The database opens only once no reset is left, and resets run one after the other. A reset or a restore asked for once an open has begun waits for it, then the open starts again ([update of 2026-12-15](#update-2026-12-15-a-reset-waits-for-an-open-under-way)).
- Each step of an erase has the same 3 seconds, closing the database included. A late step does not keep the next ones from running. Except for stopping and closing, a step that has still not settled means that the erase has failed, and the database does not open in this process until it settles: it could delete what the person records next, or write the marker over it. This does not hold for clearing Apple's store, which deletes no data ([update of 2026-12-22](#update-2026-12-22-a-filter-left-by-an-erase)). The launch gate opens nothing either meanwhile, and "Try again" looks for the marker again, since the late step may be the one that writes it.
- Reminder planning is paused first, before the marker, since a plan being made can be waited for only while the screens are there. Pausing deletes nothing.
- The erase marker, on Android, is an empty file, `noBackupFilesDir/erase-marker`. It is written before anything is erased, and removed only once the database, its key, the videos, the reminders, the error log and the launch counter are dealt with. Both wait until the storage has it, so that a power loss changes nothing.
- A launch looks for the marker before it counts the launch, reads the error log or opens the database. If it is there, flust finishes the erase, then starts as new. An erase longer than 2 seconds is shown instead of the splash screen. If it fails, flust shows the failure and opens nothing, and offers to try again, or safe mode, which opens nothing either ([0028](0028-error-boundaries-and-safe-mode.md)). This also covers a step that never settles: the person restarts flust.
- If the marker cannot be read, or not within 3 seconds, flust opens nothing and erases nothing, and offers to try again, or safe mode. Only the latest look for the marker counts, and opening safe mode, or any screen inside it, cancels one that still runs. If it cannot be written, flust erases anyway, and tries to write it again if the erase did not finish. If it cannot be removed, the erase has failed: the next launch would erase the data recorded since.
- The reset of a database that cannot be read wrote no marker, since it kept the error log. Since 28 December 2026, it is the same erase, marker included ([0029](0029-local-error-log.md#update-2026-12-28-the-reset-erases-the-log-too)).
- On Android, the video files are in `noBackupFilesDir/videos`, each named after its video's identifier.
- Recording uses flust's own recorder, which encrypts the video in memory, so clear video never reaches the disk: `AVAssetWriter` on iOS, the Media3 muxer on Android. Android is built first. On iOS, the recorder is tested before any other part of the video journal is built there. If it fails on a platform, this record is amended first.
- On Android, the recorder uses Camera2, `AudioRecord`, `MediaCodec` (H.264 and AAC) and the fragmented MP4 muxer of Media3, which writes to a channel. That channel encrypts. CameraX is the fallback: its recorder only writes to a file, a descriptor or the media store, so flust would give it its own video output.
- Playback decrypts in memory and writes no clear file: a resource loader of AVFoundation on iOS, a data source of Media3 ExoPlayer on Android. Media3 is 1.12.0: the fragmented muxer of 1.11.1 writes neither the time of a fragment nor an index, so a video could not be read from any point, while the one of 1.12.0-rc01 writes both. The branches of the recorder and the player may use 1.12.0-rc01. **They are merged into `main` only with the stable 1.12.0.**
- The player turns off Media3's diagnostics (`setUsePlatformDiagnostics(false)`), which Android may share with Google. The `WAKE_LOCK` permission that ExoPlayer adds is blocked.
- A video lasts at most 10 minutes: enough for a journal entry, about 195 MB at 720p and 2.6 Mbit/s. It takes at most 256 MiB, about 37 % more, which only stops an encoder that goes over its rate. Recording starts with at least 200 MiB free and stops under 100 MiB, so that the database can still write.
- The video files are left out of iOS device backups. The key of the database never reaches another phone, where the videos could not be read, and they would fill the backup. Android backs nothing up ([0011](0011-encrypted-sqlite-storage.md)).
- The person marks a video as a good day, for the emergency screen. flust never picks one. The player opens only once the app lock is passed, and starts without sound there ([Features](../product/features.md#video-from-a-good-day)).

The storage came before the recorder and the player. Their pull requests must complete it:

- The recorder sets `stopRecorder` and the player sets `stopPlayer` (`StorageDeps`). Each can be called again, and when nothing is running.
- The recorder checks the chunks of the rows still recording at launch, as above.
- A missing video whose file exists again gets its state back. The row does not keep the state it had: the chunk scan decides from the file itself, and the file is never cut. A video that was damaged can so come back as interrupted. A version flust does not know cannot be checked, so that video stays missing.

## Consequences

- The declaration of flust's cryptology gets a new use of AES-256-GCM, and no new algorithm or library ([Release](../development/release.md#encryption-export)).
- iOS has the erase marker too, from the [update of 2026-12-15](#update-2026-12-15-the-erase-marker-on-ios).
- A lost database key makes the videos unreadable, like the rest of the data.
- A migration backup of the database can hold the key of a video deleted later, encrypted like the rest, until the backup is deleted.
- flust maintains a recorder and a player in Swift and Kotlin, and the build gets the camera and microphone permissions, which the release check must expect.
- Media3 is not a cryptography library, but what it ships is checked for unused ciphers when its version is chosen.
- An iPhone restored from its own backup can have rows without files: such a video is shown as missing, and can be deleted.
- A power loss can take what was not yet forced to the storage, besides the chunk held in memory.
- The recorder and the player wait for Media3 1.12.0. The format and the storage do not.

## Update, 2026-12-15: a reset waits for an open under way

Until then, a reset that started after the database had begun to open ran beside it. On a first launch, it could delete the key the open had just stored, and leave a database that no key opens: the next launch offered to erase everything. On a second mount of the app, the open could show data the reset had just erased. A restore asked for at that moment could be lost.

- A reset, the preparation of a restore and its commit wait for the attempt of an open under way, then run in the chain of resets as before. An open still waiting for earlier resets does not count: a reset asked for then runs first, as before.
- An attempt that a reset or a restore waited for closes what it opened, since the reset deletes it and the restore replaces it, waits for them, then opens again: on no data after a reset, on the restored data after a restore. The person sees no failure screen. An erase step that is not finished still keeps the database closed.
- `src/data/storage-service.test.ts` holds an open midway, after a first launch stored its key and on a second mount, and checks each case.

## Update, 2026-12-15: the erase marker on iOS

Until then, iOS had no erase marker, so an erase cut short there was not finished by the next launch.

- `modules/flust-video` gets an iOS part that holds only the erase marker, under the same three functions as on Android, so that both platforms share one adapter. The video journal itself stays on Android, and stays an idea.
- The marker is the empty file `erase-marker` in Application Support. Unlike `no_backup` on Android, it goes into the phone's backups, since the database does too ([threat model](../security/threat-model.md#known-limitations)): a restore replaces the whole container of the app, so a backup taken while an erase was cut short brings the marker back with the data, and the next launch finishes the erase. Left out, it would let that restore bring back data the person asked to erase. Writing it and removing it wait for the file and its folder to reach the storage with `F_FULLFSYNC`, since `fsync` alone leaves them in the drive's cache on Apple's systems. A write also syncs `Library`, since it may have created Application Support. A file system that cannot sync a folder is accepted, as on Android, or no erase could ever end. Only writing the marker creates its folder. A folder that is not there holds no marker, a folder that cannot be read fails the check rather than guess, and removing a marker already gone succeeds.
- The launch and the erase flow do not change: they already used the marker on every platform.
- The Swift code is compiled by the `ios-build` job of the native builds. No iPhone has run it yet: the [manual checklist](../development/manual-checklist.md#ios) has the step.

## Update, 2026-12-22: a filter left by an erase

On iOS, an erase also clears Apple's store, which holds the filter ([0057](0057-ios-content-filter.md)). That store holds nothing of the person, so an erase that could not clear it no longer fails.

- When everything else is gone, the marker is removed even if the store was not cleared, or did not answer within 3 seconds. Left in place, it would erase the new journey at a later launch. flust then says that the filter may still be on, and opens as new.
- Clearing the store is not one of the steps that keep the database closed while they are late. A late clear ends before any other call to Apple's store, so it can only act on the filter that the erase was to clear.
- Every other failure, alone or with this one, keeps the rules above. The paths and their ends are in [0057](0057-ios-content-filter.md#every-end-of-an-erase).

## Update, 2026-12-28: the video code is removed

The app shipped code that encrypts videos, and nothing called it. It was still there to review, to test, to list among the algorithms of the app, and to run at each launch and at each erase over a folder that was always empty.

What is removed, on Android and in TypeScript:

- The format, its cipher, the recovery of a recording cut short and the folder of the videos (`ChunkReader`, `ChunkSource`, `ChunkWriter`, `VideoCipher`, `VideoFormat`, `VideoRecovery`, `VideoFiles`), with their tests and the vectors of `test/fixtures/video-format.tsv`.
- The rows of the videos and their keys (`src/domain/video.ts`, `src/data/video-repository.ts`), the cleanup at launch (`src/data/video-cleanup.ts`), and the steps of an erase that stopped a recorder and a player and deleted the video files.

What stays:

- The erase marker, on Android and iOS, with the same file, the same functions and the same place in an erase. `modules/flust-video` holds nothing else and keeps its name: a new one would change the iOS pod, its tests and the build for no gain to the person.
- The table `video`, which migration 7 creates. Phones with a build of flust have already run it, so it does not change, and dropping the table would take a new one. It is empty on every phone, and stays out of the backup.

No phone holds a video or the key of one. No version had a recorder, no function of the module wrote a video file, and no screen or service created a row. What can be left on an Android phone is the folder `no_backup/videos`, which each launch created to list it: it is empty, takes no room that counts, and goes when the app is uninstalled or its data cleared. An erase does not remove it, and never did.

If the video journal comes back, the code is in the history, last in the parent of the commit that removes it. It came with the pull requests 62, for the format, and 63, for the storage. The journal would need again:

- the format and its vectors, the folder, the rows, the cleanup at launch once per process, and the steps of the erase, in the order of this record, with their tests;
- a line in the declaration of the cryptology ([Release](../development/release.md#encryption-export));
- what was never built: the recovery at launch, the recorder and the player.
