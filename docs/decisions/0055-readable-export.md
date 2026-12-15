# 0055 Readable export

## Context

V0.3 adds an export. People should be able to read their data and take it elsewhere without flust. An encrypted export would need flust, or another tool, to be read, and would do the same job as the encrypted backup planned for the same version.

## Decision

- The export is a readable copy, not encrypted, made only when the person asks for it. It is one JSON file, `flust-export-YYYY-MM-DD.json` after the local day, indented so that it reads in any text editor. If the video journal is built, videos are added only if the person also selects them.
- It holds what a backup holds ([0054](0054-encrypted-backup.md)), read the same way in one transaction, and written as a person reads it: the journey's start, the lapses with their place, context and plans, the urges and how they ended, the check-ins, the journal notes, the ranks unlocked, the reasons, the risk moments and the plans. Instants are local times with their offset, such as `2026-12-13T10:24:00+01:00`: a note keeps the offset it was written at, and the other times, stored without one, take the phone's zone. Days are dates. The choices flust offers are written out in the app's language, the person's own words exactly as written, and a value flust cannot read is kept as stored rather than dropped. The names of the fields are in English whatever the language, so that a tool reads any export the same way. The settings are left out, and so are the ids that only link or order rows. A test fails when a migration adds a column the export neither reads nor leaves out.
- A warning comes first, and the person confirms it. The screen says that anyone who can open the file can read it, that the chosen folder may sync to a cloud, and that flust can neither protect nor delete the copy afterwards. When the app lock is on, flust then asks to unlock.
- On Android, the system's "save as" dialog (`ACTION_CREATE_DOCUMENT`), the one of the backup, gives the place of the file. It grants flust that one file and no folder, and flust keeps no access to it. The file is made in memory, written, read back and compared, with no clear temporary copy of its own and no share sheet. Its bytes are cleared once written, in JavaScript and in the native module, along with the copy read back; the strings made on the way stay until they are collected. iOS waits for its own dialog. This replaces the folder picker first chosen (`Directory.pickDirectoryAsync` of expo-file-system), which would have granted the whole folder. Changed on 13 December 2026.
- The export never holds a key, neither `database-key` nor `diagnostics-key` nor the key of a video.
- The export is for reading. flust does not import it.

## Consequences

- The export adds no cryptography, so nothing to the declaration ([Release](../development/release.md#encryption-export)).
- The exported files are outside flust's protection, and erasing everything in flust does not delete them ([threat model](../security/threat-model.md#known-limitations)).
- flust sends nothing itself. A folder that syncs is synced by the app or the system that owns it, which flust cannot detect reliably, so the warning always shows.
- `Share` stays reserved for the error report ([0029](0029-local-error-log.md)).
- A write that fails, or that does not read back as written, deletes the file, and flust says so.

## Update, 2026-12-15: the export on iOS

Until then, iOS had no "save as" dialog, so the export showed on Android only.

- `modules/flust-backup` gets an iOS part with the two dialogs of the backup and the export, `saveAs` and `pickBackup`, under the same names as on Android. Sealing and opening a backup still wait for an Argon2id for iOS ([0054](0054-encrypted-backup.md)), so only the export comes to iOS now. In JavaScript, `file-dialogs.ts` holds the dialogs on both platforms, and the backup of Android adds its cryptography to them.
- iOS has no dialog that hands an app the one new file the person names, as `ACTION_CREATE_DOCUMENT` does. Its export dialog copies a file the app already has. flust writes the export to a temporary copy, in a folder of its own in the app's temporary directory, readable only while the phone is unlocked when it has a passcode (`completeFileProtection`). The dialog copies it where the person chooses, then flust reads that file back with the access the dialog grants to it, compares, and deletes the temporary copy, whether the save succeeds, fails or is cancelled. A copy left by a save cut short is deleted at the next start of the app. Unlike Android, flust deletes nothing outside its own folders on iOS: the system writes the saved file, and whether the URL it returns is the new file, or one it replaced or kept beside under the same name, is not known for sure. A saved file that reads back different, or cannot be read back, since the access the export dialog grants is not known to hold on every provider, is left where it is: the screen says the export could not be checked and that the file may still be in the folder, in clear.
- UIKit refuses without a word to present a dialog over a sheet still closing, and a dialog closed with the sheet under it tells nothing. So on iOS the export starts once its last confirmation is gone from the screen, or after a second and a half should the sheet never say so, and its buttons and going back wait from the confirmation on. A presentation still refused is tried again for a few seconds, each try checked after a pause, the last included, and never twice once UIKit has taken it; a dialog UIKit still shows after the save has ended closes at once, then ends the save with an error, and the temporary copy is deleted.
- The temporary copy is the price of a dialog that grants flust no folder. The alternative, a folder picked by the person where flust writes the file itself, would make no copy but grant flust the whole folder, more than Android does. Decided on 15 December 2026.
- The temporary copy exists for the seconds the dialog shows. Once deleted, its pages may stay on the flash memory until they are reused, like a database a restore replaced ([threat model](../security/threat-model.md)).
- A provider that does not answer is waited for at most 30 seconds for the read back and two minutes for the file a restore opens, then the read fails: the export then says it could not be checked.
- The "open" dialog of the restore reads the chosen file in place, through the access granted to that file only, and makes no copy.
- The bytes of the export the module receives are not cleared: Swift gives no way to clear a buffer that may be shared. They are freed once the save ends. The copy read back for the comparison is the module's own: it is read into a buffer made at its full size at once, so that it never moves, and cleared, as on Android.
- The Swift code is compiled by the `ios-build` job of the native builds. No iPhone has run it yet: the [manual checklist](../development/manual-checklist.md#ios) has the steps.
