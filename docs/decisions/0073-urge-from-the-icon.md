# 0073 The urge screen from the icon

## Context

In a hard moment, opening flust, waiting for home and finding the button are steps where someone can give up. Android and iOS both show actions on a long press on an app's icon. One that opens the urge screen saves those steps, without a widget or an app extension.

An action must not undo what other decisions protect. No web page or other app can open a screen of flust or detect it ([0035](0035-no-url-scheme-in-production.md)), the lock comes before any screen ([0023](0023-app-lock.md)), and the discreet mode hides the name and the icon of flust ([0060](0060-discreet-mode.md)). A visit to the urge screen is recorded as it opens ([0016](0016-lapse-records-and-urge-events.md)), so an opening that nobody asked for would put a false urge in the statistics.

## Decision

### The action

- One action, "Respirer" in French and "Breathe" in English, in the language chosen in flust. It says nothing of what flust is about. Its icon is neutral too: the "wind" icon of Lucide in grey on Android, from the set that flust already uses ([0066](0066-lucide-icons.md)), and the "wind" symbol of the system on iOS.
- The phone is given the action once the onboarding is over, at each launch and each change of language, and it is taken back when there is no journey, such as after an erase. It is therefore missing until flust has been opened once after an install, or after the update that brings it. An action written in the app's manifest would be there at once, but before the onboarding too, and in the phone's language.
- It is a few lines in `modules/flust-privacy`, which already holds the launcher entries that the action depends on. `expo-quick-actions` (MIT) does the same and more. flust needs one action, and the parts that matter here are its own: the tap that no other app can imitate, and the move between the two identities.

### Android

- The action is a dynamic shortcut, from Android 7.1. Its intent starts the launcher entry that is on, as a tap on the icon does, with a random secret made on the device. flust takes the intent for a tap on the action only when the secret is the one it gave the phone.
- Any app can start flust, which shows it. None can open the urge screen that way without the secret: an app that guesses wrong opens flust as its icon does.
- The secret serves once. A new one takes its place as the tap is noted, at each launch, and at each change of language or identity. Android keeps the intent that started flust, and starts it again with that intent from recent apps: the old secret then opens nothing. flust does not store the secret. Android keeps it with the action and gives it back to flust.
- Android gives the launcher the label and the icon, not the intent. On Android 13 and 14, the search index of the system holds the whole action by default, and the launcher and the assistant that the person has chosen can read it there. Android 15 leaves it out by default, and the maker of the phone or Google can change that setting. The launcher starts the action anyway. An assistant that read the secret could open the urge screen, which the person would see.
- When it starts a dynamic shortcut, Android only adds the flag that brings the task of flust to the front. The screens that are open stay, with a note being written. For an action written in the manifest, it would also add the flag that closes them.
- An activity of its own, not exported, would have needed no secret. But on Android 12 and 13, an app that starts such an activity by its name gets one error when flust is there and another when it is not, and nothing shows: a silent way to detect flust. The secret adds no component, so nothing new to find.
- The action is attached to the launcher entry that is on. When the discreet mode changes it, the new entry is turned on, the action moves to it, then the old entry is turned off: Android removes an action along with its entry. A phone that refuses the move does not stop the change, and the next launch sets the action again. The launcher takes the small icon that it adds to an action from that entry, so it is the notebook in discreet mode.
- The person can drag the action to the home screen, and Android lets no app prevent it or take it back. It follows the language, the identity and the secret like the other one. After an erase it stays, with its neutral name, and only opens flust. The next journey changes its secret.
- flust never reports a use of the action to Android. It calls neither `reportShortcutUsed` nor `pushDynamicShortcut`, which reports one as well, and gives the action no category, person or capability. The launcher knows what is tapped on it, as for any app.

### iOS

- The action is a dynamic Home Screen quick action. iOS hands it to the app itself: no link, web page or other app can stand in for it.
- iOS shows it on the icon that is on, so the discreet mode changes nothing.

### What a tap does

- The module keeps the tap until JavaScript takes it, once, so it is not lost while flust starts. With the lock on, it waits for the unlock like a notification tap, and the later of the two wins. The help stays within reach on the lock screen.
- A tap is for the unlock that follows it, within five minutes. Given up at the lock, it would otherwise open the urge screen at a later unlock, and record a visit nobody asked for. The time is read on the clock of the lock's wait, which counts sleep and which the date of the phone does not move ([0024](0024-lock-wait.md)). A notification tap has the same limit when flust was already running behind the lock. One that starts a locked flust has none, since the phone gives no time with it: it opens its screen whenever flust is unlocked, as before, and records no visit.
- The urge screen opens over what was there, and closing it goes back to it. A note being written keeps its text under it. A sheet left open on the screen under it, such as the question asked before a note is left, closes and comes back after: it is a window of its own, and would have hidden the urge screen. This holds for notification taps too.
- While its countdown runs, an urge screen already open is never opened twice, so its visit is recorded once. The help over it closes. A note or a check-in over it stays, since it may hold a text not saved yet: the urge screen is right under it.
- Once its 20 minutes are over, an urge screen left open was for another urge. The tap ends its visit as closed and opens a new screen, with its own countdown and its own visit. A note over the old screen stays, with its text, under the new one. The help over it stays there too.
- The calm screen after "J'ai tenu" ([0070](0070-lines-that-move.md)) gives its place to the new urge screen at any time, under another screen too, so that "Revenir à l'accueil" never leads to an earlier "Tu as tenu.". When the urge screen was over another screen than home, such as a note, that button reads "Revenir" and leads back to it.
- Before the end of the onboarding, the tap is dropped. On the screens of an erase, of a restore that is replacing the data and of a storage failure, nothing is there to take it: it waits, then opens the urge screen if there is a journey, within the same five minutes.
- While a restore is only reading and checking the file, its screen is one like any other, and the urge screen opens over it. The restore goes on. If it succeeds, every screen closes as the data is replaced, the urge screen with them, and its visit goes with the old data.

## Consequences

- No permission, no dependency, no URL scheme and no extension is added.
- Android keeps the label, the icon and the intent of the action. The launcher in use sees that flust has an action named "Respirer".
- The visit of an urge screen left open lasts until the tap that replaces it, or until it is closed. Its length means nothing, and the statistics do not use it.
- On iOS, a system dialog that flust has open, such as the choice of a folder for an export, stays over the urge screen until it is closed.
- A phone whose launcher shows no actions loses nothing: the icon opens flust as before.
- Nothing in flust tells of the action yet.
- The long press itself, the launchers and the start of the app are checked by hand ([Manual checklist](../development/manual-checklist.md#action-of-the-icon)).
