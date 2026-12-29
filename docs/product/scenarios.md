# Scenarios

This document lists edge cases and the expected behavior of flust for each of them. It is the reference for tests and for the manual release checklist.

## Time

Rule: store UTC timestamps and recompute durations on display. Never count with a running timer.

| Case                                 | Expected behavior                                                                                                                                                                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Daylight saving time change          | The streak stays correct. Durations come from UTC timestamps, so no hour is gained or lost.                                                                                                                                                                       |
| Time zone travel                     | The streak duration does not change. Dates and times are displayed in the current time zone.                                                                                                                                                                      |
| Leap years                           | February 29 counts as a normal day.                                                                                                                                                                                                                               |
| Midnight                             | The day counter changes on elapsed time since the start point, not on calendar midnight.                                                                                                                                                                          |
| Clock moved backwards                | The counter is never negative and never jumps forward when the clock is corrected again. Before the start of the streak, it says that the phone's time seems wrong.                                                                                               |
| Clock moved forwards                 | Ranks unlocked while the clock is ahead stay unlocked after it is corrected. See below.                                                                                                                                                                           |
| Lapse logged while clock ahead       | The lapse keeps its recorded time. After the clock is corrected, home and the statistics say that the phone's time seems wrong, instead of a count, until real time reaches it. All that time, home offers to undo it, with its date and a sheet that asks first. |
| Start date in the future             | Refused. The date picker does not allow it and the value is validated before saving.                                                                                                                                                                              |
| App closed for weeks                 | On next launch, the streak and total clean days are recomputed from timestamps, and pending rank unlocks are shown.                                                                                                                                               |
| Counter reaches 3 and 4 digits       | The counter font shrinks so the number fits on one line.                                                                                                                                                                                                          |
| Check-in and time zone travel        | A check-in stays on the local day it was first saved on. Today's check-in is the one stored for the current local day.                                                                                                                                            |
| Check-in open at midnight            | Saving after midnight stores a check-in for the new day. The previous day's check-in is not changed.                                                                                                                                                              |
| Low mood for several check-ins       | The card with the help numbers comes first on home, whole without scrolling, until it is closed for the day.                                                                                                                                                      |
| Check-in left after writing its note | The back button, Android back and gestures ask first, as on the note screen. Nothing is asked for choices alone, or when nothing was written.                                                                                                                     |
| Journal and time zone travel         | A note stays on the local day it was written on, and shows the time it was written at, with the offset of that moment.                                                                                                                                            |
| Journal week start                   | "This week" and "Last week" start on the first weekday of the device's region, such as Monday in France.                                                                                                                                                          |
| Journal and clock set back           | A note dated after today shows under "This week". Editing a note never changes its date.                                                                                                                                                                          |

A clock set forwards can unlock ranks early. This is accepted: the app is personal, with no competition, and guarding against it by keeping the latest time ever seen would freeze or distort the counter once the clock is corrected.

## Ranks and lapses

| Case                                      | Expected behavior                                                                                                                                                                                                                                               |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Several ranks unlocked while closed       | The unlock screen shows the highest rank and lists the others.                                                                                                                                                                                                  |
| Undo a lapse                              | The lapse is removed and the previous streak is restored. Total clean days are recomputed; the rank is left as it is.                                                                                                                                           |
| Undo after midnight                       | The undo is offered until local midnight after the lapse was logged, and never less than an hour after it.                                                                                                                                                      |
| Undo after a plan change                  | The plan in place before the lapse comes back, unless the plan was edited again since.                                                                                                                                                                          |
| Undo after plans were edited              | Only the plan the lapse changed comes back, and only if it was not edited or removed since. Other plans, including one that moved up to first, are never touched. The last plan is never removed.                                                               |
| Rank reached just after a lapse           | No unlock screen for six hours after the lapse was logged. The rank shows on the badge at once and is announced when the six hours end.                                                                                                                         |
| Second lapse just after a rank            | If it lowers the total under a rank reached and not announced yet, that rank is stored with the lapse and stays, without its unlock screen. A yearly seal too.                                                                                                  |
| Two lapses on the same day                | Both are recorded. The streak restarts from the latest one. The rank is not lowered.                                                                                                                                                                            |
| Backdated lapse                           | The lapse is recorded at the chosen time, which cannot be in the future and comes at least a minute after the last lapse or the start point. The streak restarts from that time. The rank is not lowered.                                                       |
| Lapse screen left after writing an action | The back button, Android back and gestures ask first, as on the note screen. Nothing is asked for choices alone, or when nothing was written.                                                                                                                   |
| Lapse saved without an answer             | It is logged now, without any detail.                                                                                                                                                                                                                           |
| Ocean and a seal reached together         | An onboarding that starts more than two years back shows Ocean's screen alone, named "Océan, an II", and records the seal with it.                                                                                                                              |
| Yearly seal reached                       | Home shows the "Nouveau sceau" screen once, with the same hold after a lapse as a rank.                                                                                                                                                                         |
| Lapse dated before the start              | flust never writes one. If the database holds one, the app opens with everything, and the streak, the total, the calendar, the statistics and the undo go without that lapse. Its row stays, in the backup and the export too, and the error log notes it once. |
| Seal kept after a backdated lapse         | A backdated lapse that takes the total below a seal's 365 days keeps the seal, like a rank ([0061](../decisions/0061-yearly-seals.md)).                                                                                                                         |

## Unresponsive user

| Case                               | Expected behavior                                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Several reminders ignored in a row | Reminders space out automatically, then one a day at most from the third day without opening the app.          |
| App not opened for 7 days          | One kind message is sent, "How are you doing these days?", then the app stays silent until it is opened again. |
| Missed check-ins                   | Never shown as failures, in the check-in, the journal or the statistics.                                       |
| Notification permission refused    | Everything works without it. The reminder stays off, and the reminders screen offers the system settings.      |
| Onboarding interrupted             | The onboarding resumes at the same step on next launch.                                                        |
| Onboarding steps skipped           | Skipped steps get default values, which can be changed later in the settings.                                  |

## Journal

| Case                               | Expected behavior                                                                                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New note left empty                | The note is never saved and the screen closes without asking. A title without text is never saved, but leaving asks first, so the title is not lost by mistake.                                 |
| Leaving with unsaved changes       | The close button, Android back and gestures ask whether to keep writing or discard the changes.                                                                                                 |
| Note too long                      | Typing stops at the limit: 120 characters for the title, 10,000 for the text, in UTF-16 units, so an emoji can count twice. A prompt that would not fit is not inserted, and a message says so. |
| Note deleted                       | Deleting asks for confirmation and says it is permanent. The note is removed from the encrypted database.                                                                                       |
| Note deleted while edited          | Saving says the note no longer exists and offers to save the text as a new note.                                                                                                                |
| Note cannot be opened              | A calm message replaces the editor: the note no longer exists, or it could not be read, with a retry.                                                                                           |
| Note opened with nothing behind it | Closing goes back to the journal when there is no screen to go back to.                                                                                                                         |
| Save or delete fails               | A message says so, the text stays on screen and the user can try again.                                                                                                                         |
| Journal cannot be read             | A calm message offers to try again. It never leads to a reset.                                                                                                                                  |
| App closed while writing           | Unsaved text is lost: nothing is written outside the encrypted database before "Save".                                                                                                          |

## Notifications

Notification text is always neutral and never reveals what the app is about.

| Case                                  | Expected behavior                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permission revoked later              | Every reminder is turned off, in the settings and on their screen, which explains how to allow them again. Allowing them again turns none back on by itself.                                                                                                                       |
| Reminders that cannot be read         | Their screen says so, and offers to try again.                                                                                                                                                                                                                                     |
| Reminders restored on a new phone     | flust asks for the permission once, when the restored data opens and flust is unlocked. Refused, every reminder goes off. A phone where it was refused before is not asked. If flust is closed with the question still on screen, the next launch asks again and nothing goes off. |
| Risk moments changed                  | The reminders of the evening and the weekend follow at once.                                                                                                                                                                                                                       |
| Focus mode                            | Notifications follow the system Focus settings. The app does not try to bypass them.                                                                                                                                                                                               |
| Android reboot                        | Alarms are cleared by the system. flust sets them again after boot, after an update and on next launch.                                                                                                                                                                            |
| Android exact alarm restrictions      | flust never asks for exact alarms. Reminders can arrive a few minutes late, and Doze can batch them.                                                                                                                                                                               |
| Two reminders held by Doze            | Both show when the phone lets them through.                                                                                                                                                                                                                                        |
| Time zone change                      | Reminders keep their wall time, such as 21:00, in the new zone. On Android, flust converts them again when the zone or the clock changes. A rank reminder keeps its instant.                                                                                                       |
| Lapse logged                          | No reminder follows a lapse. A rank reached in the six hours after it is announced once they end, in the daytime.                                                                                                                                                                  |
| Notification tapped while locked      | The app asks to unlock first, then opens the reminder's screen.                                                                                                                                                                                                                    |
| Everything erased                     | Planned and delivered reminders are cancelled before the data is erased.                                                                                                                                                                                                           |
| iOS limit of 64 pending notifications | A plan holds about twenty notifications at most, a week ahead, well under the limit.                                                                                                                                                                                               |

## Lock and encryption

| Case                                | Expected behavior                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Biometrics refused                  | The passcode is used.                                                                                                                                                                                                                                                                                                                             |
| Biometrics unavailable              | The passcode is used.                                                                                                                                                                                                                                                                                                                             |
| Biometrics changed on the device    | The system decides whether biometrics are still trusted, and offers the device passcode otherwise. Data stays readable: the key is not bound to biometrics.                                                                                                                                                                                       |
| Forgotten passcode                  | flust has no passcode of its own. The device passcode is reset through the device, and flust data is not affected.                                                                                                                                                                                                                                |
| Erase from the settings             | Two steps say what is erased and that it is permanent. A backup can only restore what was saved in it. On Android, the filter and the app's icon stay as they are, and the first step says so. Storage is closed, the database, its backup and the key are deleted, and the onboarding starts again. If erasing fails, trying again erases again. |
| Erase of data that cannot be read   | The same erase as from the settings, from the storage screen: the reminders, the error log and the launch counter go too. If it fails, flust offers to try again or safe mode, and never opens what is left.                                                                                                                                      |
| Erase cut short                     | The next launch finishes it before opening anything, then shows the app as new.                                                                                                                                                                                                                                                                   |
| Only the iPhone filter is left      | Everything else is erased. A screen says that Apple's filter may still be on and how to remove it in Settings, and offers to try again or to continue. flust opens as new, and a filter still in the store takes the wait, unless flust's access is denied.                                                                                       |
| Failed unlock attempts              | The first two are free. Then each one waits longer: 30 seconds, 1, 5 and 15 minutes, up to 1 hour. Changing the clock does not shorten it, and a restart resumes it. A system interruption does not count.                                                                                                                                        |
| Device screen lock removed          | The lock is paused, and the settings say so. It works again once a screen lock is set.                                                                                                                                                                                                                                                            |
| Screen lock that iOS cannot confirm | The lock stays on and offers the passcode. Only iOS saying that no passcode is set pauses it.                                                                                                                                                                                                                                                     |
| Longer lock delay chosen            | The phone asks to unlock first. Cancelled, the delay stays the same and the settings say so. A shorter one asks nothing, and neither does a paused lock.                                                                                                                                                                                          |
| App sent to the background          | Its content is covered at once. Coming back within the chosen delay uncovers it; after it, the app asks again.                                                                                                                                                                                                                                    |
| Link to flust                       | Production builds register no URL scheme, so a web page can neither detect flust nor open it. A link that still reaches the app opens home at launch and is ignored while it runs.                                                                                                                                                                |
| Reinstall on iOS                    | The iOS keychain keeps keys after uninstall. On reinstall, the app detects a stale key with no matching data and replaces it.                                                                                                                                                                                                                     |
| Phone restored without the key      | The data cannot be decrypted. The app offers a reset.                                                                                                                                                                                                                                                                                             |
| Database that does not open for now | A phone that is full, busy or short of memory gives "Try again", then safe mode. A reset is offered only when SQLite says that the file is damaged or that the key does not open it.                                                                                                                                                              |
| Any write to storage                | Every write runs in a transaction, so an interrupted write never leaves partial data.                                                                                                                                                                                                                                                             |
| Schema migration                    | A backup of the data is made on the device before every schema migration. A backup that cannot be read never replaces the data, and is deleted only when the data is still there.                                                                                                                                                                 |

## Backup

| Case                                  | Expected behavior                                                                                                                                                                                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Passphrase too short                  | The button stays disabled, and the line under the fields says how many characters are missing. Characters are counted after Unicode NFC, so an accent counts once however it was typed.                                                                                   |
| Confirmation differs                  | The button stays disabled, and a line says the two passphrases are not the same once the confirmation is as long.                                                                                                                                                         |
| App lock on                           | The phone asks to unlock before anything is read. Cancelled or failed, nothing is read or written, and the screen says the backup was not made.                                                                                                                           |
| Save dialog closed                    | The screen comes back as it was. No file was created.                                                                                                                                                                                                                     |
| flust locks with the dialog open      | On an iPhone, the dialog closes. Once unlocked, the screen says the file could not be checked, since the person may have just saved it. On Android, the dialog stays, and flust asks to unlock once it is closed. A dialog that was not open yet does not open on either. |
| flust locks before the dialog opens   | No dialog opens and nothing is written. Once unlocked, the screen says that flust locked in the meantime and that no backup was made.                                                                                                                                     |
| A file has the same name              | The system numbers the new file, and the screen gives the name it got.                                                                                                                                                                                                    |
| An existing file chosen               | The dialog asks to replace it. flust truncates it and writes the backup. If it cannot be opened, the old file stays as it was.                                                                                                                                            |
| flust killed while the dialog is open | The dialog has already created an empty file, which flust cannot delete. The app opens again without saying the backup was saved. The format refuses it as too short to be a backup.                                                                                      |
| Name hidden by the folder's provider  | The screen says the backup is in the chosen folder, without a name.                                                                                                                                                                                                       |
| Data cannot be read                   | No dialog opens and nothing is written. The screen says the data could not be read.                                                                                                                                                                                       |
| Backup too large to restore           | Over 16 MiB, no dialog opens and nothing is written. The screen suggests exporting the data to keep a copy, deleting some long notes, then trying again.                                                                                                                  |
| Writing fails                         | The file is read back after the write. When the write fails or the file differs, it is deleted, and the screen suggests trying again or choosing another folder.                                                                                                          |
| Writing fails over an older file      | On Android, the older file is lost once the write has begun, and the screen says that a replaced file is lost too. One that could not be opened for writing stays as it was.                                                                                              |
| Argon2id cannot run                   | Such as for want of memory on an old phone. Nothing is written, and the screen suggests closing other apps.                                                                                                                                                               |
| iPhone                                | The same screen. The encrypted file goes through a temporary copy that the system's export dialog copies, deleted however the save ends, as for the export.                                                                                                               |
| Not checked, on iPhone                | When the saved file cannot be read back, or differs, flust leaves it, and the screen says a file may still be in the folder and may not open.                                                                                                                             |

## Restore

| Case                                       | Expected behavior                                                                                                                                                                                                                      |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| From the welcome screen                    | No warning and no confirmation, since nothing is there yet. Once restored, the app opens on home.                                                                                                                                      |
| From the settings                          | A red card says everything will be replaced. With the app lock on, the phone asks to unlock before the dialog. A sheet asks once more before the restore.                                                                              |
| Open dialog closed                         | The screen comes back as it was.                                                                                                                                                                                                       |
| flust locks with the dialog open           | On an iPhone, the dialog closes, and the screen comes back as it was once unlocked. On Android, the dialog stays, and flust asks to unlock once it is closed.                                                                          |
| flust locks before the dialog opens        | The same, for the restore: nothing was changed.                                                                                                                                                                                        |
| Wrong passphrase or damaged file           | Both fail on the first chunk and cannot be told apart. The screen says so, and nothing changed. The passphrase can be typed again.                                                                                                     |
| File cut short                             | Refused like a damaged file, before anything changes.                                                                                                                                                                                  |
| A file of another kind                     | Refused as not a backup, without the signature that starts every backup, or when its length or content says so.                                                                                                                        |
| Backup from a newer flust                  | A newer file format, snapshot format or schema is refused, and the screen asks to update flust.                                                                                                                                        |
| Content flust cannot read back             | A row a column refuses, no journey, or a value the app cannot read: refused, and the data in use stays as it was.                                                                                                                      |
| File too large for the memory left         | On Android, the screen says that the phone is short of memory and suggests closing other apps. It says nothing of the file.                                                                                                            |
| Argon2id cannot run                        | Nothing changes, and the screen suggests closing other apps.                                                                                                                                                                           |
| flust killed during the restore            | Before the restored database has its final name, the next launch deletes it and opens the data in use. After, the next launch puts it in place, as after a migration cut short.                                                        |
| Restored database refused at the next open | It fails the checks run after a migration: it is deleted, the data in use opens, and the error log records it. One that the phone cannot read this time is kept, and "Try again" opens it.                                             |
| Storage cannot close or the move fails     | The data in use is still there, and the retry screen opens it.                                                                                                                                                                         |
| flust mounted twice by Android             | The restore is given up while another storage is open, and the data in use stays. Trying again works once only one is left.                                                                                                            |
| Lock on this phone and in the backup       | A lock that is on stays on, with its delay, whatever the backup says. When it is off, the one of the backup applies, as on a new phone: it asks for the phone's own face, fingerprint or code, and stays paused without a screen lock. |
| After the restore                          | The language, the theme and the reminders follow the restored settings. The attempts of the lock and a request to stop the filter start again. The filter's state stays the phone's own: on an iPhone, a filter that is on stays on.   |
| iPhone                                     | The same screens and checks. A backup made on Android opens on an iPhone, and the reverse, with the same passphrase.                                                                                                                   |

## Export

| Case                                | Expected behavior                                                                                                                                                                                                                                                                                               |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before anything is read             | The screen says the file is not encrypted, that anyone who opens it can read it, that the chosen folder may sync to a cloud and that flust can no longer delete it. It also says that flust cannot restore it. A sheet asks once more, and says again that the file is not encrypted and may sync.              |
| App lock on                         | The phone asks to unlock before anything is read. Cancelled or failed, nothing is read or written, and the screen says nothing was exported.                                                                                                                                                                    |
| Save dialog closed                  | The screen comes back as it was. No file was created.                                                                                                                                                                                                                                                           |
| flust locks with the dialog open    | On an iPhone, the dialog closes. Once unlocked, the screen says the file could not be checked, since the person may have just saved it. On Android, the dialog stays, and flust asks to unlock once it is closed: the file is written after the unlock. A dialog that was not open yet does not open on either. |
| flust left again before the unlock  | On Android, nothing is written. The empty file of the dialog is deleted, and an older file stays as it was. The screen then says that flust did not stay open until the end and that nothing was exported, or that an empty file may be left when it could not be deleted or be told from an older one.         |
| flust locks before the dialog opens | The same, for the export: nothing was exported.                                                                                                                                                                                                                                                                 |
| A file has the same name            | The system numbers the new file, and the screen gives the name it got.                                                                                                                                                                                                                                          |
| Data cannot be read                 | No dialog opens and nothing is written. The screen says the data could not be read.                                                                                                                                                                                                                             |
| Writing fails                       | The file is read back after the write. When the write fails or the file differs, it is deleted, and the screen suggests trying again or choosing another folder.                                                                                                                                                |
| Writing fails over an older file    | On Android, the older file is lost once the write has begun, and the screen says that a replaced file is lost too. One that could not be opened for writing stays as it was.                                                                                                                                    |
| A value flust cannot read           | Kept in the file as stored, never dropped.                                                                                                                                                                                                                                                                      |
| Erase everything                    | The exported file stays where it was saved: flust cannot reach it.                                                                                                                                                                                                                                              |
| iPhone                              | The system's export dialog copies a temporary copy of the file, readable only while the phone is unlocked when it has a passcode, and deleted however the save ends. The dialog shows once the last sheet is gone.                                                                                              |
| Not checked, on iPhone              | When the saved file cannot be read back, or differs, flust leaves it, since it deletes nothing outside its own folders on iPhone, and the screen says it may still be in the folder, in clear.                                                                                                                  |

## Statistics

| Case                                | Expected behavior                                                                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| First day, nothing logged           | The calendar shows today in progress and the days before the start dimmed, one streak in progress, and "not enough data yet" below.    |
| A lapse today                       | Today has the grey ring of a day with a lapse, a new streak starts, and the previous one is listed with its dates. No record is named. |
| A check-in skipped                  | Nothing changes: a missing check-in is never shown, in the calendar or anywhere else.                                                  |
| Fewer than three events             | Contexts and hours say there is not enough data yet. Places wait for three lapses with a place.                                        |
| Two moments or slots tie at the top | Both are listed by count; the hours name no leading slot.                                                                              |
| A move to another time zone         | Past lapses and visits are read in the new zone, as the week strip reads them.                                                         |
| A journey of several years          | The arrows go back to the month of the start. Ten streaks show, then "Voir les plus anciennes" shows the rest.                         |
| Reading fails                       | The calendar and the streaks stay. Contexts and hours say they could not be read, with "Réessayer".                                    |

## Discreet mode

| Case                                        | Expected behavior                                                                                                                      |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| The notebook chosen on Android              | flust closes, as the screen said before. The home screen and the app list show "Carnet", and recent apps no longer show flust.         |
| The notebook chosen on iOS                  | The system says the icon changed. The icon is the notebook, the name under it stays flust, and the app stays open.                     |
| A reminder in discreet mode                 | Its small icon is the notebook in grey. The name flust stays at the top, with its icon on recent Android versions, as the screen said. |
| The filter on in discreet mode              | Its notification has the notebook too. The system's VPN screens name the session "Service en arrière-plan", and the app flust.         |
| Everything erased                           | The notebook stays on the home screen. The onboarding starts again, and the settings show "Mode discret" as "Activé".                  |
| A backup restored on another phone          | The other phone keeps its own icon: a backup does not carry the choice.                                                                |
| The launcher drops the shortcut             | The app stays in the app list under its new name. The screen said to look for it there.                                                |
| The phone's language differs from the app's | The launcher names the notebook in the phone's language, the app in its own.                                                           |

## Emergency screen

| Case                             | Expected behavior                                                                                                                                                                                    |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opened from a notification       | The app asks to unlock first when the lock is on, then opens the emergency screen directly.                                                                                                          |
| Phone call or app in background  | The timer counts the time elapsed since the screen opened, so it shows the correct remaining time when the user comes back.                                                                          |
| Phone time changed on the screen | The timer and the breathing follow a monotonic clock in the foreground: changing the phone's time neither freezes nor skips them.                                                                    |
| Reduced motion enabled           | Breathing guidance and transitions use no large movement.                                                                                                                                            |
| No touch while breathing         | The screen stays on until the countdown reaches zero. Under a note, the help or the lock, and in the background, the phone sleeps as usual ([0068](../decisions/0068-screen-on-while-breathing.md)). |
| Countdown reaches zero           | The countdown stays at "0 min restante" and a calm line asks whether it has passed.                                                                                                                  |
| App killed on the screen         | The visit stays recorded with its start, without an end or an outcome.                                                                                                                               |

## Help resources

| Case                                                              | Expected behavior                                                                                                               |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| No region on the device                                           | "Another country": 112, with the advice to dial the local number if it does not connect, and the findahelpline.com link.        |
| Region not in the list                                            | The same. When the device is set to an unlisted EU country, 112 is named as the official number.                                |
| Canada, where 911 is not available                                | The 911 row says to dial the local police or emergency number instead.                                                          |
| Listed country without a confirmed listening line                 | Portugal and Monaco show their emergency numbers and the findahelpline.com link.                                                |
| Listening line reachable only from its own country                | The Netherlands' 113 says so in its detail, so someone abroad knows to look elsewhere.                                          |
| French overseas department                                        | The French numbers an official page confirms there: all four, except in Mayotte, which shows 3114 and 112.                      |
| Abroad, or a region setting that differs from where the person is | The country tag shows another country's numbers. The choice is not stored and the screen opens on the device region again.      |
| App language and region differ                                    | The numbers follow the region, the text follows the language.                                                                   |
| No phone or messages app, such as a tablet                        | A calm line gives the number to dial or text by hand.                                                                           |
| Call or text started                                              | The phone or messages app opens with the number filled in. Nothing is dialed or sent without the person. flust records nothing. |
| Back from a call with the lock on                                 | The chosen lock delay applies, as after any other app.                                                                          |
| Opened from the emergency screen                                  | Help opens over it. The countdown and the visit keep running, and going back returns to them.                                   |
| After a lapse                                                     | The lapse screen shows no help numbers: a lapse is not a crisis.                                                                |
| A number checked over 400 days ago                                | A unit test fails, which blocks CI and the release until the entry is checked against its official source again.                |
| Network                                                           | No request. The findahelpline.com link opens outside flust and carries no country.                                              |

## Devices

| Case                            | Expected behavior                                                                                                                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Small screens (iPhone SE)       | Every screen fits or scrolls. No text or button is cut off.                                                                                                                         |
| Large text sizes                | Text scales with the system setting. Layouts wrap or stack instead of truncating; a few texts in places of fixed size are capped ([0032](../decisions/0032-accessibility-pass.md)). |
| Screen readers                  | Every interactive element and every emblem has a label.                                                                                                                             |
| Double tap                      | The second tap does nothing on what has just come, a step, a sheet or a screen, or on what was under it. Scrolls, text fields, the tab bar and TalkBack never wait.                 |
| Screen that changes in place    | A screen reader hears the title of what comes, such as the next step of the onboarding, without cutting what it was reading.                                                        |
| Link that nothing can open      | The address shows under the row that was tapped, to use by hand, and is announced.                                                                                                  |
| Orientation                     | Portrait only.                                                                                                                                                                      |
| Low memory and background kills | No data is lost. Drafts and onboarding progress are saved as the user goes.                                                                                                         |
| App update with existing data   | Existing data is migrated and kept.                                                                                                                                                 |

## Languages

| Case                           | Expected behavior                                                             |
| ------------------------------ | ----------------------------------------------------------------------------- |
| Unsupported system language    | The app falls back to English.                                                |
| Device language chosen         | The app follows the phone's language, also after a change made while it runs. |
| Everything erased              | The app goes back to the device language.                                     |
| Plurals                        | Plural forms follow each language's rules ("1 day", "2 days").                |
| 12 and 24 hour formats         | Times follow the device setting.                                              |
| Longer strings, such as German | Layouts allow longer strings without truncation.                              |

## Theme

| Case                         | Expected behavior                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Nothing chosen, the default  | The app is dark, whatever the phone's theme.                                                                         |
| Theme chosen in the settings | It is applied at once and at each launch, whatever the phone's theme.                                                |
| Same as phone, when chosen   | The app follows the phone's theme, also after a change made while it runs, in the background or locked.              |
| Before storage opens         | The splash screen, safe mode and the storage failure screens are dark: the choice is only in the encrypted settings. |
| Light theme shown at launch  | The splash screen is dark, then the app is light from its first screen.                                              |
| Change of theme during use   | Nothing is closed: what is being typed stays, and a locked app stays locked.                                         |
| Unknown stored theme         | The app is dark.                                                                                                     |
| Backup without a theme       | The app is dark after the restore.                                                                                   |
| Everything erased            | The app is dark again.                                                                                               |

## Privacy

| Case             | Expected behavior                               |
| ---------------- | ----------------------------------------------- |
| App switcher     | Content is blurred.                             |
| Network requests | An automated test fails on any network request. |
| Logs             | No personal data is written to logs.            |

## Crashes

There is no remote crash reporting. Errors go to a local, encrypted log without personal data: no message, no user content. The person can read the report and share it through the share sheet; nothing is ever sent by flust. See [0028](../decisions/0028-error-boundaries-and-safe-mode.md) and [0029](../decisions/0029-local-error-log.md).

| Case                                                | Expected behavior                                                                                                                                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Error in a screen                                   | That screen shows a calm message with "Try again" and "Back to home". The tab bar and the other screens keep working.                                                                                                           |
| Error in the gates (storage, lock)                  | A root message offers "Try again". It shows no data.                                                                                                                                                                            |
| Two launches in a row stop before a screen          | The app starts in safe mode, which offers to try again, to see and share the error report, or to erase everything. It shows no data. The report asks for the phone's authentication first, unless the phone has no screen lock. |
| An erase cannot be finished or looked for at launch | Nothing opens. The app offers to try again, or safe mode, whose "Try again" opens the app only once no erase is left to finish.                                                                                                 |
| Data cannot be opened at launch                     | The app offers to try again. If the phone's secure storage or flust's files still cannot be reached after that, it offers safe mode too. Nothing is erased unless the person asks for it there.                                 |
| Error report shared                                 | The report screen shows the exact text first. It holds times, screens, error types, codes and code locations, never user content.                                                                                               |
| Back from the share sheet                           | flust does not ask to unlock for less than a minute away, or the delay chosen if it is longer, as after a file dialog.                                                                                                          |
| flust locks with the share sheet open               | On an iPhone, the sheet closes with what it opened. From safe mode, which is outside the lock, it stays.                                                                                                                        |
| Keystore not readable yet                           | Errors are kept in memory and written to the log once the key can be read.                                                                                                                                                      |
| Everything erased                                   | The error log, its key and the launch counter are erased with the rest.                                                                                                                                                         |
| Corrupted settings                                  | Settings fall back to their defaults. User data is not affected.                                                                                                                                                                |

## Later versions

### V0.2 content filter

| Case                                                           | Expected behavior                                                                                                                                                                            |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VPN killed by the system on Android                            | The app detects it and shows that the filter is inactive.                                                                                                                                    |
| Android filter settings that cannot be read                    | flust says that the filter is not protecting, never that it is off. A request stays, and the filter can be turned on with Strict YouTube.                                                    |
| Another VPN active on Android                                  | Only one VPN can run at a time. The app shows that the filter is inactive and explains why.                                                                                                  |
| Android Private DNS overriding the filter                      | The app detects it and explains how to turn Private DNS off.                                                                                                                                 |
| Browsers using DNS over HTTPS                                  | The app explains that these browsers bypass the filter and how to disable DNS over HTTPS in them.                                                                                            |
| iOS Screen Time access removed in Settings                     | When flust opens and reads it, it shows that the filter is inactive and offers to turn it back on. It asks for the access only after a tap.                                                  |
| iOS Screen Time access that flust cannot confirm at a launch   | flust says that it can't confirm that the filter is protecting, and offers to check the access. Home and the settings say that the filter is to check.                                       |
| iOS filter turned off, and flust cannot confirm it             | flust says that it can't confirm that the filter is off, and offers to check the access, which finishes turning it off and never turns it on. Home says nothing.                             |
| iOS filter turned off with flust's access denied               | It shows as off. If Apple still holds the filter, flust says that it can come back once the access is given again.                                                                           |
| iOS filter removed from Screen Time                            | The same, with the reason.                                                                                                                                                                   |
| iOS filter on after a restore                                  | It still counts as wanted, and turning it off takes the request, the 20 minutes and the confirmation. With flust's access denied, it shows as off, and counts again once the access is back. |
| iPhone without a passcode, without an Apple Account or offline | The filter stays off, and the screen says what to do. Closing the dialog says nothing.                                                                                                       |
| Delay bypass through clock changes                             | Changing the device clock does not shorten the 20 minute delay.                                                                                                                              |

### Video journal (idea)

The video journal is kept as an idea ([Features](features.md#video-journal)). These cases hold if it is built.

| Case                          | Expected behavior                                                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| Camera or microphone refused  | The app explains why access is needed. The text journal stays available.                                 |
| Storage full                  | Recording does not start, or stops and keeps what was recorded. The user is told why.                    |
| Call during recording         | The call screen sends flust to the background: recording stops and what was recorded is kept, encrypted. |
| flust leaves the foreground   | Recording stops and what was recorded is kept, encrypted.                                                |
| Crash during recording        | At the next launch, the good part of the video is kept, and marked as interrupted.                       |
| Video file gone               | The video is shown as missing, and can be deleted.                                                       |
| Video from a newer flust      | It stays in the list and is never shown as damaged. flust refuses to open it.                            |
| Database that does not open   | No video file is deleted.                                                                                |
| Erase while a video records   | Everything is erased, even if the recorder does not stop.                                                |
| No video marked as a good day | The emergency screen does not show the video button.                                                     |
| App locked                    | No video is shown before the lock is passed.                                                             |

## Production incidents

- Releases use a phased rollout on both stores.
- A hotfix goes through a hotfix branch and a new store release.
- There are no over-the-air updates, since they need network access.
- Security issues follow [SECURITY.md](../../SECURITY.md).
- User reports come through the support page, with an optional exported log.

## Testing tools

- Jest with fast-check for property-based tests of date and rank logic.
- React Native Testing Library for screens.
- Maestro for end-to-end flows.
- A manual checklist on a real iPhone and a real Android device before each release.
