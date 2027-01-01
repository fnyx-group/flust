# 0011 Encrypted SQLite storage

## Context

[0001 Local-first](0001-local-first.md) requires user data to be encrypted at rest with keys held by the platform keystores. The data is relational (a journey, its lapses, unlocked ranks, settings, and later journal entries), and its schema will change across releases. Storage must also survive the cases a phone goes through: an iOS keychain that outlives an uninstall, a phone restored from a backup without its keys, a damaged file, an update that changes the schema, an app downgraded after one.

## Decision

- Data is stored in one SQLite database, `flust.db`, through `expo-sqlite` with SQLCipher enabled by its config plugin (`useSQLCipher`).
- The database key is 32 bytes from `expo-crypto`, stored as hex by `expo-secure-store` with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`: readable once the phone has been unlocked after a restart, never synced, never restored to another device. It is passed to SQLCipher in raw form (`PRAGMA key = "x'...'"`), which skips key derivation: the key is already random.
- The app refuses to open or create a database when `PRAGMA cipher_version` is empty, so a build without SQLCipher can never write plain data.
- Startup is a state machine (`src/data/open-storage.ts`) with one outcome per case:

  | Case                                    | Outcome                                                                                            |
  | --------------------------------------- | -------------------------------------------------------------------------------------------------- |
  | No key, no database                     | First launch: create the key, then the database.                                                   |
  | Key and database                        | Normal launch: open, check with `quick_check`, migrate if needed.                                  |
  | Database but no key                     | `key-missing`: a reset is offered.                                                                 |
  | Key but no database                     | The stale key is replaced and the app starts fresh.                                                |
  | Backup but no database                  | Restored if it passes the checks, otherwise `storage-unavailable`, or `key-missing` without a key. |
  | Wrong key or damaged file               | `database-unreadable`: a reset is offered, only once SQLite says so (update of 2026-12-28).        |
  | Keystore not readable yet               | `key-unavailable`: retry only. A reset here could erase good data.                                 |
  | Database from a newer app version       | `schema-too-new`: retry only, the data is kept for the update.                                     |
  | Migration failed                        | `migration-failed`: the backup is restored, retry only.                                            |
  | File system or keystore error otherwise | `storage-unavailable`: retry only.                                                                 |
  | Start of the journey invalid            | `journey-corrupted`: a reset is offered, after storage is closed.                                  |

Each step is ordered so that a process killed at any point leads to one of these cases on next launch.

- The schema version is `PRAGMA user_version`. Before migrating a database that holds data, the app closes it, copies the file to `flust.db.pre-migration.tmp`, then renames the copy to `flust.db.pre-migration`: a copy cut short never takes the backup's name, and a leftover temporary copy is deleted at the next launch. Each migration runs in a transaction together with its version number. On failure the database is replaced by the backup. A backup found at startup means a migration was interrupted. Once the key is read, the backup is restored only if it opens with the key, passes `quick_check` and has a schema version between 1 and the latest this build knows; otherwise the database is kept and the backup deleted, which the local error log records as `backup-discarded`, kind only. A backup is deleted only when `flust.db` exists: without it, as after a restore cut short, the backup may be the only copy, so a backup that fails the check, perhaps for a passing reason, leaves every file and the key in place and opening reports `storage-unavailable`, for the next launch to try again. While the key is missing or cannot be read, neither file is touched. This is safe because no write happens before storage is open, and the backup is removed before it opens. Removing a database, a backup or its temporary copy also removes their `-journal`, `-wal` and `-shm` files, before the file itself, so that a process killed halfway never leaves a journal that SQLite would apply to the next file of that name; a fresh start removes any left by older builds. The temporary copy is not synced to disk before the rename, so a power loss can leave a renamed backup that is empty or incomplete. That is acceptable: `quick_check` rejects it, and the database it was copied from is still there, kept consistent by SQLite.
- Published migrations are frozen: a test records the SHA-256 of each migration file and fails if one changes.
- Every write runs in a transaction. All statements go through a single connection and a queue, so a transaction never picks up a statement issued elsewhere. expo-sqlite's exclusive transactions are not used: each one opens a new connection, which SQLCipher would need to key again.
- Repositories (`src/data/*-repository.ts`) read rows through the domain validators (`restoreJourney`, `isRankId`) and return `Result` types. Features reach them through `useStorage()`, provided by `StorageGate` in the root layout, which also shows the reset and retry screens.
- A reset deletes the temporary copy and the backup, then the database, then the key, and asks for two explicit confirmations.
- Android backup is off: `allowBackup` is false, and a local config plugin (`plugins/with-android-no-backup.ts`) adds data extraction rules that exclude every domain from cloud backup and device-to-device transfer, which Android 12 and later perform even when `allowBackup` is false.

## Consequences

- Data at rest is unreadable without the key, and the key never leaves the phone. A restored or transferred database cannot be decrypted, so the app offers a reset rather than crashing.
- There is no way to recover data once the key is lost. Export, if added later, is the only way to move data between phones.
- On iOS the encrypted database is included in device backups, because expo-file-system cannot exclude a file from backup without custom native code. The key is not, so a backup restored to another phone ends in a reset. See the [threat model](../security/threat-model.md).
- Later lots add their tables through new migrations. A released migration is never edited.
- Tests run the real SQL on `node:sqlite` in memory, with fakes for the keystore, random bytes and files; SQLCipher itself is checked by hand on devices (see [Testing](../development/testing.md)).
- The four Expo modules are native: adding them required a new development build.

## Update, 2026-12-25: a Keystore error never loses the key

On Android, one Keystore key encrypts the two keys that expo-secure-store keeps for flust, those of the database and of the error log. expo-secure-store 58.0.4 broke the promise of `key-unavailable`. It asked the Keystore whether it holds the key with `containsAlias`, which answers no for any error. It then deleted the stored key of the database, the only copy, and flust offered a reset of data it could no longer read. A write during such an error, such as the error log recording that failure, could also replace the Keystore key, and make both items unreadable. This was found by reading the sources, not seen on a phone.

flust now patches the package (`patches/expo-secure-store@58.0.4.patch`). The algorithm, the key, its alias and the stored format do not change: the data already on phones stays readable, with or without the patch.

- The key is looked up with `getKey`. From Android 12, it returns nothing only for a missing key, and throws for any error, which flust reads as `key-unavailable`.
- On Android 7 to 11, `getKey` also returns nothing when the Keystore cannot be reached. The patch then asks it to delete an alias that never exists. That deletes nothing, and throws if the Keystore does not answer. If it answers, the key is looked up once more. Each lookup opens a new connection, since one lost with the Keystore service does not come back: a retry can then succeed.
- A read deletes nothing. An item whose key is gone, or that another key encrypted, reads as no key: flust shows `key-missing` and offers a reset. The item stays until a new one replaces it, or a reset or an erase removes it. Removing it never needs the Keystore.
- No key is created or replaced while an item is stored, unless the Keystore says that the key is missing. A Keystore that calls the key invalidated is not enough, since only a key that requires authentication can be, and flust's does not.
- With no item stored, as on a first launch or after an erase of everything, there is nothing to lose, and the package looks the key up as before. Only the connection is new each time: on Android 7 to 11, a Keystore service that restarted while flust ran would otherwise fail every retry until flust is launched again.
- Erasing everything removes the items, not the Keystore entry. An entry that is broken for good is replaced by the first write that follows ([next update](#update-2026-12-25-a-broken-key-is-replaced-once-nothing-is-stored)).
- A Keystore entry that never reads again, though it is there and items are stored, now keeps `key-unavailable` and its retry at each launch, where flust used to offer a reset. Once a retry has failed too, safe mode is within reach, with the error report and the erase ([below](#update-2026-12-25-a-way-out-when-storage-never-opens)). flust cannot tell this case from a passing error, and a reset offered at once could erase good data.

The package ships a prebuilt library, which a patch of its sources does not change, so `package.json` has it built from source (`buildFromSource`). The release check fails on a build without the patch ([Release](../development/release.md#patched-expo-secure-store)).

On iOS, the package reads `errSecItemNotFound` alone as a missing key, throws for every other status, and deletes nothing when it reads. Nothing changes there.

## Update, 2026-12-25: a broken key is replaced once nothing is stored

A Keystore entry broken for good still blocked flust when nothing depended on it any more. After an erase of everything, a new start stayed on `key-unavailable` on Android 7 to 11 when the entry could not be read, and on every version when it could but the Keystore refused to use its key.

The patch now replaces the key when a write fails with a Keystore or cipher error and no item is stored, then tries the write once more. If that fails too, the error goes up as before, and nothing loops. The algorithm, the key's parameters, its alias and the stored format do not change.

- No item means none at all: those of the database and of the error log, which share the key, any item written by an older version of the package, and any that requires authentication. While one of them is stored, the key stays, and so does `key-unavailable`.
- This is decided after the failure, from the preferences in memory and from their file. Android gives an empty list for a file that it cannot read, so the file itself must be missing or hold an empty list. A damaged file, the copy that Android keeps beside it during a write, or a folder that cannot be listed, or whose listing leaves out a file that is there, all mean that nobody can tell, and the key stays.
- One lock covers a whole write, from the look at the key to the item saved. Without it, another write could save an item under the old key just before it is replaced.
- The error may be a passing one, and the key a good one. Replacing it then loses nothing, since what it encrypted is gone.
- A database file can still be there without its key item, as when an erase could not delete it, or when only the preferences were deleted. It was already unreadable: the only copy of its key was in that item. flust still shows `key-missing` and offers a reset, and creates no database key before it. The error log can replace the Keystore key meanwhile, which changes nothing for that file.

What remains:

- While an item is stored, a key broken for good is never replaced, and flust cannot tell it from a passing error.
- The reset that the storage screen offers removed the item of the database only, and a broken key stayed with the error log's item. Since 28 December 2026, it removes both, as erasing everything does ([0029](0029-local-error-log.md#update-2026-12-28-the-reset-erases-the-log-too)).
- A preferences file damaged for good, with a key that is broken too, needs an erase that removes the file itself ([next update](#update-2026-12-25-a-file-of-keys-that-cannot-be-read)).
- An error that is neither a Keystore nor a cipher error for Java, such as a `ProviderException` when the Keystore cannot make a key, replaces nothing.

On iOS, nothing changes.

## Update, 2026-12-25: a file of keys that cannot be read

On Android, the keys of the database and of the error log are two items of one preferences file, `shared_prefs/SecureStore.xml`. Android reads it once for each launch, and gives an empty list if that read fails. flust then took the key for missing, the error log recorded that and wrote its own key, and Android replaced the file with the list it had: the only copy of the database key was gone, though nobody had asked for anything. A write that failed was also ignored, so that flust could create a database whose key had never reached the disk. Both were found by reading the sources of Android 7, 11, 12 and 17, not seen on a phone.

The patch of expo-secure-store now looks at the file when the list is empty. The file's name and format, the key, its alias and its algorithm do not change.

- An empty list is believed only if the file is certainly empty: absent, holding an empty list, or of no length, as a first write cut short leaves it. A file of no length holds nothing to save, so flust treats it as a first launch, or as a missing key if there is a database.
- Otherwise the patch asks Android to read the file again. If the list is still empty, reading, writing and removing an item all fail and the file stays as it is. flust shows `key-unavailable`, and the error log keeps its entries in memory. "Try again" reads the file again, and so does a new launch: when the error was a passing one, the data is back.
- Android keeps a copy of the file, `SecureStore.xml.bak`, during a write, and takes it back by itself at the next read if the write was cut short. The patch leaves that to Android, and only waits for a write in progress before it judges the file.
- A write that Android reports as failed now fails for flust too, and the list in memory gets its former value back. On a first launch, flust shows `key-unavailable` and creates no database; once there is room, "Try again" starts it. The error log writes nothing under a key that was not saved, and tries again at its next entry.

A file damaged for good must not block flust for ever. When the person has confirmed an erase of everything, or the reset of the storage screen, removing the database key first reads the file again, then deletes the file and its copy if it still cannot be read. The key of the error log goes with them. If the file cannot be deleted, the erase fails and says so. Clearing the error report alone never deletes that file: it fails while the file cannot be read.

What remains:

- For such a file, the storage screen offers "Try again" and no reset, since flust cannot tell damage from a passing error. The erase is reached through safe mode, which it offers once a retry has failed too ([next update](#update-2026-12-25-a-way-out-when-storage-never-opens)).
- A file that reads as a list with only some of its items is believed. Android writes a new file whole before it drops the copy, so a write cut short does not leave one.
- The error log's own key can be lost with a damaged file, and with it the errors of earlier launches.
- A removal that fails is reported, but the item then reads as missing until flust is launched again, or until the next write completes the removal. flust only removes items that it no longer wants.
- From Android 9, if memory runs out while Android reads the file, it gives that error back until flust is launched again: "Try again" and the erase fail until then, and nothing is lost.

On iOS, each item is on its own in the Keychain, and nothing changes.

## Update, 2026-12-25: a way out when storage never opens

A key that is there and never reads again left the person on "Try again" at each launch, with no other choice shown. The retry screen now also offers safe mode ([0028](0028-error-boundaries-and-safe-mode.md)), under "Try again", once a retry has failed too. Nothing is ever erased by itself: the erase keeps its two steps.

- A retry is a press of "Try again", on the retry screen or in safe mode, whose new attempt fails. Time, a return from the background and the attempt of a launch do not count, so a phone that was only locked never leads there.
- It is not kept across launches: after each one, the first failure offers "Try again" alone, and one more press that fails offers safe mode. Nothing is stored for this.
- It holds for `key-unavailable` and `storage-unavailable`, which may never pass. The other reasons keep "Try again" alone: `cipher-unavailable`, `schema-too-new` and `migration-failed` wait for an update of flust, and `storage-failed` comes after a database that opened and passed its check.
- `storage-unavailable` can come with intact data: the copy before a migration failed, as on a full phone, a migrated database is ready but its backup cannot be removed, or `secure_delete` could not be set. It also covers a backup that is the only copy left and never opens. Freeing space or restarting the phone may be enough, so the screen says to do both, and safe mode says that the data may still be here and to restart the phone before choosing to erase.
- With safe mode offered for `key-unavailable`, the screen no longer asks to unlock the phone, since the person has just used it. It says that secure storage is not available, and to restart the phone. No screen says that the data is lost, which flust does not know. Screen readers read the new message, as the screen otherwise looks the same.
- "Try again" does not move between the first of these failures and the next: "Open safe mode" already holds its place under it, invisible, disabled and hidden from screen readers. It moves up only when a failure that never offers safe mode, such as `migration-failed`, gives way to one of these. That invisible place is then where "Try again" was, and does nothing. Repeated taps meant for "Try again" never open safe mode.
- The next screens can still put another action under those taps: "Try again" in safe mode is where "Open safe mode" was, and would close it or run an unfinished erase again, and "Erase and start over" is where "Try again" was. These buttons, "Erase everything" in safe mode, and the one that confirms the reset, do nothing within a second of showing, or of an earlier tap, so any number of quick taps never goes through (`src/ui/use-deliberate.ts`). Slower taps on one place could still go through both steps of the reset, so its confirmation has "Cancel" first, as the confirmation sheets do, and the erase under it.
- The erase needs no key: it removes the stored items without the Keystore, or the Keychain items on iOS. flust then starts as new if it can make a key. If it cannot, the retry screen says that the data has been erased, and does not ask to unlock a phone in use, until storage opens or flust is launched again. Safe mode then no longer says that data may be left. The reset screen has the same title when the new file does not open, instead of saying that nobody can recover the data. An erase that did not finish keeps the general title, never the erased one. A later launch cannot tell this from a key that does not read, and says again that the data can't be opened or decrypted.
- The error report opens as in safe mode, after the phone's own check. Its key sits next to the one of the database: when neither can be read, it holds the errors of this launch only.
- The app lock is not weakened. Its settings are in the database, which is closed, and safe mode was already within reach without the lock, by closing flust twice during the splash screen. "Try again" there opens the app through the lock.

Rejected: offering safe mode at the first failure, which would put an erase in front of someone whose phone only needs a moment.

## Update, 2026-12-27: the retry stands out before the erase

The reset screen now has "Try again" first, as the main button, and "Erase and start over" under it, in the red of an erase: the button that stood out was the one that erases.

- Its confirmation keeps "Cancel" first and the erase under it, as the confirmation sheets do. Under them, the place of "Erase and start over" stays empty: it holds that same button, invisible, disabled and hidden from screen readers, so it is as high at any text size (`src/ui/button-place.tsx`, which the retry screen uses too).
- A tap that goes on at the place of "Erase and start over" then reaches nothing, whatever its rhythm. A tap at any other place of the first step never leads to the confirmation. Both steps still do nothing within a second of showing, or of an earlier tap.
- `test/reset-places.test.tsx` lays the buttons out from their styles and the width of the bundled fonts, and taps at each height, at several speeds, at the default text size and at 2.0.

## Update, 2026-12-28: an error that may pass is never taken for damage

Any error of SQLite while the database opened, such as a full disk, a lock or a lack of memory, was reported as `database-unreadable`, and flust offered to erase intact data.

- `database-unreadable` now needs proof: SQLite's code 11, a damaged file, or 26, a file that the key does not open, or a `quick_check` that finds something wrong. Every other error, known or not, is `storage-unavailable`: "Try again", then safe mode once that has failed too.
- A `quick_check` also gives a row for a page that the phone could not read: "unable to get the page. error code=10", or "failed to get page 34" with no code at all for a page of a long text or of the free list. Neither is proof of damage.
- That proof is asked for twice, on two connections. When the read of the first 16 bytes of the file fails, SQLCipher takes a random salt, derives another key and answers 26 over an intact file. Bytes that fail at every read still end on the reset screen.
- expo-sqlite gives the code in the text of its error only, "Error code 11: ...". `src/data/sqlite-error.ts` reads it there, and an expo-sqlite that words it otherwise would lead to "Try again", never to an erase. An error of `execAsync`, which the migrations use, has no code at all, only SQLite's own words, such as "database or disk is full": those of the errors that may pass are known too.
- The check is now `quick_check(1)`, which stops at the first thing it finds, and the version is read only from a sound file. SQLCipher refuses every read after a page that it cannot decrypt, with a code that says nothing: going on would hide the damage behind it.
- Some damaged pages still give no proof. Checked with SQLCipher's source on a file of 63 pages, one of them overwritten: 46 were called damaged, 12 gave "unable to get the page. error code=1", which leads to "Try again" and then safe mode when it is the database, and 5 held nothing any more and changed nothing.
- The copy made before a migration, or by a restore, was deleted when its check failed for any reason. It now goes only when it is proven damaged or has a version this build does not know, and only once the database itself opens. When the phone could not read it this time, nothing is deleted and nothing opens: "Try again".
- For the copy alone, `cipher_integrity_check` completes the proof. A damaged page of a long text can give "failed to get page 34" at every launch, as a page the phone could not read does, and the copy would then keep an intact database closed for good. Reading further does not tell them apart: after a read that fails, SQLCipher tries to decrypt what it did not get, then answers every read as if the file were damaged. This check reads each page from the file again. It says "HMAC verification failed" for a page that was read and does not match its seal, and "error reading" for one that was not read. A copy goes when the first is all it says, on two connections. The database itself is not asked, since the answer would lead to an erase while most of it may still be read.
- Checked with the source of SQLCipher 4.17.0 that expo-sqlite ships, with stand-in ciphers, on a copy of 58 pages made by flust. With any one page overwritten, or cut at 233 lengths, storage opened every time. With a read that fails or memory that runs out while the copy is checked, the copy was kept and restored at the next launch, or restored at once, but for the case below.
- What remains: a copy with a page that the disk never gives again keeps the database closed, and safe mode is the way out. When the read of the first 16 bytes of the copy fails on both connections, while the database itself opens, a good copy still looks damaged and goes.
- A backup that a restore could not write because the phone was full or busy is no longer called unreadable. The screen says that the restore did not work and to try again.

## Update, 2026-12-28: one impossible lapse no longer takes the journey down

One lapse dated before the start made the whole journey `journey-corrupted`, and flust offered to erase everything, the journal included. flust never writes such a row, so it can only come from a bug, a file edited by hand or damage that no check saw.

- The journey goes without that lapse, and without one whose date is no date. The streak, the total, the calendar and the ranks count from the start and the lapses that remain. The statistics leave it out too, with its place and its context, and so does the line on home that offers its undo.
- Its row is not touched. It stays in the backup and in the readable export, as stored, and a backup that holds one can be restored.
- The error log keeps one `lapse-left-out` entry, its kind only ([0029](0029-local-error-log.md)).
- An invalid start still leads to the reset screen, which offers only to try again or to erase: without it, there is nothing to count from. No path of the app is known to create one. Offering the readable export there first was considered and left for later, since storage is closed and the lock is not above that screen.

## Update, 2027-01-01: a connection waits for the one that is writing

Changing the text size of the phone with flust open could end on "Impossible d'ouvrir tes données pour l'instant", over intact data. "Réessayer" then opened them. Seen twice on an emulator, with `storage-unavailable` in the error report each time, and not again in some fifteen tries.

- Android then starts the screen again in the same process. The new one opens the database while the connection of the one before may still be writing, such as the end of a visit to the urge screen. Neither expo-sqlite nor flust set a waiting time, so SQLite answered "database is locked" at once. Two connections on one file outside the app do the same, and the second opens with a waiting time. The lock was not caught in the act on the emulator: it is the likely cause, not a proven one.
- Each connection now waits up to 2 seconds (`busy_timeout`) for another to finish. A write is short, so the wait should not be noticed. It stays under the 3 seconds that an erase gives to each step, so that storage still closes in time. A write of the old screen no longer fails either when the new one is reading.
- expo-sqlite runs each connection's work on a pool of threads, so one that waits does not hold up the one it waits for.
- After 2 seconds, the error is what it was: "Réessayer", and no data is touched.
