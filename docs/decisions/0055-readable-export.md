# 0055 Readable export

## Context

V0.3 adds an export. People should be able to read their data and take it elsewhere without flust. An encrypted export would need flust, or another tool, to be read, and would do the same job as the encrypted backup planned for the same version.

## Decision

- The export is a readable copy, not encrypted, made only when the person asks for it. It is a JSON file. If the video journal is built, videos are added only if the person also selects them.
- A warning comes first, and the person confirms it. It says that anyone who can open the files can read them, that the chosen folder may sync to a cloud, and that flust can neither protect nor delete the copy afterwards. When the app lock is on, flust then asks to unlock.
- The person chooses the folder with the system's picker (`Directory.pickDirectoryAsync` of expo-file-system, 58.0.14 today). flust writes straight into it, with no clear temporary copy of its own and no share sheet.
- The export never holds a key, neither `database-key` nor `diagnostics-key` nor the key of a video.
- The export is for reading. flust does not import it.

## Consequences

- The export adds no cryptography, so nothing to the declaration ([Release](../development/release.md#encryption-export)).
- The exported files are outside flust's protection, and erasing everything in flust does not delete them ([threat model](../security/threat-model.md#known-limitations)).
- flust sends nothing itself. A folder that syncs is synced by the app or the system that owns it, which flust cannot detect reliably, so the warning always shows.
- `Share` stays reserved for the error report ([0029](0029-local-error-log.md)).
- An export stopped halfway can leave incomplete files in the folder, and flust says so.
