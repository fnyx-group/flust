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
