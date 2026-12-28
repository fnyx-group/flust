# 0023 App lock

## Context

flust holds intimate data. Storage is encrypted at rest ([0011](0011-encrypted-sqlite-storage.md)), but anyone holding the unlocked phone could open the app. An optional lock is expected. It must never lock the person out of their own data.

## Decision

- The lock uses the device's own authentication through `expo-local-authentication`: biometrics with the device passcode as fallback. flust has no passcode of its own, so there is nothing to forget or reset.
- It is a UI gate, not a key: the storage key stays in the keystore without biometric binding. Losing biometrics, or changing them, never makes data unreadable.
- `LockGate` sits between `StorageGate` and `SessionGate`. At a locked launch only the lock screen renders: no route mounts and the session is not loaded.
- After launch, leaving the app covers it at once, and coming back locks it once the chosen delay has passed. The delay can be immediately, 1, 5 or 15 minutes, or 1 hour, and defaults to 1 minute. Time away is the longer of the monotonic and the wall clock gaps. The monotonic clock is the one of the lock wait, which keeps running while the phone sleeps and that the date and time settings do not move ([0024](0024-lock-wait.md)). The clock behind `performance.now()` stops during sleep: with it, moving the date back while the phone slept hid the time away, and the app opened without asking. The device's screen lock is read again on each return, before deciding, so a screen lock added while away turns a paused lock back on. The app can leave again before that reading ends. Each absence is then still judged on its own: one that was long enough locks the app even while it is away, several short ones do not add up, and a return opens the app only in front, once every absence is judged. An unlock settles the absences that ended before it. An unlock, or a lock turned off or paused, also opens the app. If the reading never ends, the cover stays: leaving and coming back reads again, and decides on every absence if that reading ends. After a system screen flust opened itself, which is not covered, the cover comes as soon as flust is back when the absence was too long.
- While covered or locked, the Android back button does nothing, so it cannot change the screens kept under the cover, and no rank unlock is recorded or shown.
- Screens shown over the others are cards, not native modals, because a native modal would sit above the cover. Sheets close while locked and come back after.
- Notification taps that arrive while locked are held and replayed on unlock (`held-navigation.ts`). Production builds register no URL scheme, and a link that still reaches the running app is ignored ([0035](0035-no-url-scheme-in-production.md)).
- System screens flust opens itself, such as the passcode prompt or the notification permission, get a one-minute grace, so the app does not lock right after them.
- When the device no longer has a screen lock, the lock is paused rather than kept or dropped. The setting stays on and works again once a screen lock is set. Only a read that confirms there is no screen lock pauses it: a read that fails keeps the lock on and offers the passcode. The lock screen reads it again at each attempt, so a device whose passcode was removed is never locked out.
- Turning the lock on or off asks the device first. A stored value that cannot be read keeps the lock on.
- The lock screen offers "Unlock" when biometrics are enrolled, and "Enter passcode" as the main button otherwise.

## Consequences

- Anyone who knows the device passcode can open flust, as with any app protected this way.
- Removing the device's screen lock opens flust. Doing so already requires the device passcode.
- Data stays readable after biometric changes, a new fingerprint or a reset of Face ID.

## Update, 2026-12-24: a system screen that never answers

The system may never answer an unlock. On Android, the prompt of AndroidX drops a request made while the activity is being saved, as when the person taps "Unlock" and leaves flust at once: nothing shows and no answer comes. The lock screen then kept its buttons off until flust was restarted. Every caller of `withSystemScreen` also left the app counted as behind a system screen for good: it was no longer covered on leaving, and "Immediately" became one minute.

- A system screen counts as unanswered once flust has been in front, with nothing over it, for five seconds without a break (`unanswered.ts`). An open prompt holds this back for as long as it stays, however slowly the passcode is typed: on iOS it makes the app inactive, and on Android it sends it to the background or takes the focus of its window.
- From then on it gives no grace and no longer holds back the cover, whoever opened it. The file dialogs of iOS are the exception to the rule above: they open inside flust, which stays active. Leaving flust from one of them after five seconds covers it, and the chosen delay applies. This is stricter than before, and flust is only sent to the background from there by the person. A Screen Time request loses the grace in the same way while it is still waiting for its answer, once flust has been in front for five seconds, such as when Apple's dialog is slow to come: whether that dialog sends flust to the background on a real iPhone is not known.
- The lock screen offers its buttons again. Giving up opens nothing and does not add to the wait.
- An attempt given up is replaced by the next one, and dropped when flust goes to the background or the lock screen goes away. Its answer then does nothing: a success must not open flust for whoever holds the phone later, and a failure must not count against another attempt.
- Until then, its answer still counts. The prompt may only have been late, and the person who tapped is still in front of the same lock screen: a success is a real one, and dropping it could keep out someone whose phone does not report its prompt as above. A failure adds to the wait, since the prompt was really shown.
- A reading of the screen lock that never ends is given up the same way, and no prompt opens if it ends later. Readings can overlap: one that ends after a newer one is ignored, because an old "none" would open flust although a screen lock was set since. A confirmed "none" clears the failed attempts, even when the lock screen has gone by then.
- On Android, `expo-local-authentication` refuses every prompt while an earlier one has not answered. flust calls `cancelAuthenticate` before each prompt, for all of its callers. Each prompt follows a tap in flust, so none is in front that this could close. iOS has no such call: a first prompt that shows late may meet the second, and only the answer to the second counts.

The other screens that ask for the phone's own check are the backup, the export, the restore, the lock settings, the onboarding and the error report of safe mode. The first three also hold back going back while they wait, so the person was stuck. For all of them, a prompt given up reads as interrupted, which they already treat as not confirmed, and its late answer is lost: no backup, export, restore or setting goes on from a prompt already given up. A phone that does not report its prompt as above would refuse there a passcode typed for more than five seconds, but would still open flust.

Only the prompt is given up on these screens. The file dialogs, the permissions and Apple's Screen Time request keep waiting for their answer, and so does the reading of the screen lock before the prompt.

## Update, 2026-12-25: the file dialogs of iOS close with the lock

On iOS, the "save as" and "open" dialogs of the backup, the export and the restore show inside flust, over its lock screen. When flust locked under one left open, whoever held the phone could still finish the save, in clear for the export ([0055](0055-readable-export.md)).

- flust closes the open dialog, without an animation, when an absence was too long. This happens as soon as flust is back in front, before the screen lock is read again, since that reading may never end, and once more when flust locks. An absence within the delay closes nothing, and neither does any absence with the lock off. If the phone's screen lock was removed during a long absence, the dialog closes although the lock then turns out to be paused.
- No dialog opens while flust is locked, or while a long absence is not judged yet. The file may only be ready by then, such as a backup whose encryption was still running when the person left. The screen then comes back as after a closed dialog. This part holds on Android too, where a passcode typed for more than a minute can lock flust: the person unlocks and asks again.
- flust cannot see whether the person had just confirmed the save when it closes the dialog. The save therefore ends like one whose dialog left without a word: ten seconds are left for a file already chosen, which is then checked as usual. An empty answer that comes meanwhile does not count as a cancellation. After that the temporary copy is deleted, and the screen says that the file could not be checked and may be in the folder, never that nothing was saved. A restore ends as a closed dialog, since nothing was changed. Until then the buttons wait.
- A dialog asked for but not shown yet is given up, and that save ends as cancelled, since nothing can have been saved. A dialog still opening, or halfway through a swipe down, closes at the latest once it has appeared. UIKit may say nothing of a dialog that flust closes, so the ten seconds count from the closing itself. A dialog still there after them is closed again, up to three more times, ten seconds apart, then the save ends anyway: the dialog itself is hidden from the first try, so that nothing can be saved through it even if UIKit refuses to close it. No other dialog is presented for a save whose dialog is closing. A dialog that has given its answer is left alone: the read back or the read of the backup goes on under the lock.
- With VoiceOver, the message of a backup, an export or a restore that comes while flust is locked is read after the unlock, not over the lock screen.
- Rejected: closing the dialog as soon as flust leaves. A look at another app, within the delay, would lose the choice of the folder. The dialog may therefore show for an instant on return, before flust closes it.

On Android the gap stays, for the backup only since [28 December](#update-2026-12-28-the-export-on-android-waits-for-the-unlock). The dialog is a screen of another app, over flust. Android has a call to close it, `Activity.finishActivity`, which flust does not use: it is in the background while the dialog shows, and cannot tell a person choosing a folder from a phone left behind. It decides on the lock only once the dialog has closed, and the file is written even if flust locks then. Refusing the file after the delay would also refuse it to a person who takes more than a minute to choose a folder. This limit is in the [threat model](../security/threat-model.md#known-limitations).

No iPhone has shown this yet: the steps are in the [manual checklist](../development/manual-checklist.md#ios).

## Update, 2026-12-28: the edges of the lock

- A file dialog that the lock keeps from opening no longer reads as one that the person closed. The backup, the export and the restore say that flust locked in the meantime, that nothing was saved, exported or changed, and to try again.
- It is also refused when it is asked for while flust is away, once the absence is already too long, such as a backup whose encryption ends in the background. It used to open, and was closed on the return.
- On iOS, the share sheet of the error report shows inside flust, over the lock screen, like the file dialogs. flust now closes it at the same moments, with what it opened, such as a mail being written: whatever was written there is lost. The report opened from safe mode sits outside the lock, so nothing closes its sheet. iOS can refuse to close a sheet that is still opening: flust hides it, then asks again until it has closed, or it would take the touches meant for the lock screen. On Android the sheet is a screen of the system, and stays.
- The time in that sheet counts as time in a system screen that flust opened, as for the file dialogs, so sharing no longer locks flust on the way back with "Immédiatement". React Native says on Android that the report is shared as soon as it asks for the sheet, before flust leaves the front, so flust waits for its own return.
- On iOS, `expo-local-authentication` gives the same answer for a phone without a passcode and for any other reason that keeps iOS from asking, such as a passing error, and the lock was paused for all of them. When it says that there is none, `modules/flust-privacy` asks iOS why, and only `passcodeNotSet` pauses the lock. Any other reason reads as unknown: the lock stays on and offers the passcode. Nothing changes on Android, whose answer comes from the system's own check of the screen lock.
- The Swift has unit tests over stand-ins. What iOS really answers, and the sheet closing, are in the [manual checklist](../development/manual-checklist.md#ios).

## Update, 2026-12-28: what weakens the lock asks first

Turning the lock off asked for the phone's own check, but two other ways around it asked nothing.

- A longer delay in the settings now asks for the check too. Refused, cancelled or left without an answer, the delay stays the same and the screen says so. A shorter delay asks nothing. On a phone without a screen lock the lock is paused and nothing can ask: the delay changes at once, as for turning the lock off.
- A restore never changes a lock that is on: it keeps the lock and the delay of the phone, whatever the backup says ([0054](0054-encrypted-backup.md#update-2026-12-28-the-lock-of-the-phone-stays)).

## Update, 2026-12-28: the help numbers on the lock screen

"Besoin d'aide ?" on the lock screen shows the help numbers without unlocking ([0027](0027-offline-help-resources.md#update-2026-12-28-help-without-unlocking)). flust stays locked under them: a notification tap still waits, the back button of Android returns to the lock screen and stops there, and leaving flust or coming back from a call opens nothing. The wait between attempts goes on meanwhile.

The button does not answer while an unlock runs, from the tap to the answer of the phone, so the help never opens in front of a prompt that was just asked for. An unlock that the system leaves without an answer is given up after 5 seconds in front, and the help then opens. That prompt can still come late, over the numbers: Android could take it back, which would read as an attempt that the person cancelled, and `expo-local-authentication` has no such call on iOS. A success then opens nothing and leaves the help in place. A failure or a cancel counts as it would on the lock screen ([0024](0024-lock-wait.md)): otherwise the help would give attempts without a wait.

## Update, 2026-12-28: the export on Android waits for the unlock

On Android the save dialog is a screen of another app, which flust leaves open (see above). Whoever picked up a phone left on it could finish the save, and the export went out in clear before flust asked to unlock. The export now chooses the place first and writes later.

- Once the dialog has closed, flust waits until it is open in front, with no absence left to judge. After a short time in the dialog the file is written at once. When flust locked, it is written after the unlock, so a person who took more than a minute to choose a folder loses nothing.
- When flust is left again before the unlock, or before the screen lock has been read again, the export is given up: nothing is written, the empty document that the dialog created is deleted, and an older file chosen to be replaced stays as it was, since it was never opened. The screen then says that flust did not stay open until the end, which holds whether or not it had locked, and that nothing was exported. The empty document is deleted only when the folder's provider gives it a size of 0 and a read finds nothing in it, since some providers say 0 for a size they do not know. When it cannot be deleted, or nothing confirms that it is empty, it stays and the screen says that an empty file may be left.
- The prompt of the phone's own check is not leaving flust.
- What remains: Android closing flust while it waits, or while the dialog is open, leaves the empty document, with nothing in it, and flust does not learn of it. Only a kept access to the file could clean it later, which flust does not take. Someone who finishes the dialog of a phone left behind chooses the folder, and an owner who unlocks right after has the file written there: the screen gives its name, not the folder. A dialog finished before the delay is written, as anything else in flust is open until then.
- The backup keeps its one step. The same gap is there, but the file is encrypted with the passphrase that the owner typed: whoever finishes the dialog gets nothing that opens. They can at most have it replace a file, which the system's file manager also lets them do. Waiting would add an empty file to lose for no gain.
