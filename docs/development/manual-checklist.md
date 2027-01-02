# Manual checklist

The device checks before each release that unit tests and the [Maestro flows](testing.md#end-to-end) cannot cover. Run them on the field APK of the release bundle ([Release](release.md#field-tests)), on the `Medium_Phone_API_37.0` emulator unless a step asks for something else. `adb` commands use the production identifier, `org.fnyxgroup.flust`; the checks in [Testing](testing.md) that name `org.fnyxgroup.flust.dev` work the same with it.

Write down the build, the device and any failure in the merge request of the release. A failure blocks the release, like a failing test.

## For every release

These steps are done for each release, on the platforms it goes out on, whatever changed. They cover what no test sees and what would hurt most: an app that does not start or loses data, a lock that opens, a filter that lets through.

On Android:

- [Install and update](#install-and-update), all.
- [Startup](#startup), steps 1 and 2, and [Safe mode](#safe-mode).
- [Lock](#lock), steps 1 to 4, and [Permissions](#permissions), step 2.
- [Reminders](#reminders), step 1, and [Reboot](#reboot), step 1.
- [Time](#time), steps 1 and 3.
- [Privacy](#privacy), steps 1 to 5.
- [Accessibility](#accessibility), step 1, then home, the emergency screen, a check-in and the settings with TalkBack.
- [Content filter on the emulator](#content-filter-on-the-emulator), steps 1, 4 to 6, 10, 12, 27 and 31.
- [Backup](#backup), step 8, then [Check a backup](#check-a-backup), step 3, and [Restore](#restore), steps 4 and 6, with the file it saved.

On iPhone, in [iOS](#ios): items 1 to 4, 7, 10, 12 and 14, and the first points of item 18, up to the sites that are blocked.

The other sections are done when what they cover has changed since the last release, and all of them once before the first public one.

## Android

### First bundle

Once, on the first bundle built for Google Play, then again whenever the build setup changes:

1. Build it with `scripts/build-android-bundle.sh --field-apk` ([Release](release.md#android-bundle)). The permissions the check lists for the bundle are the same as for the local release APK.
2. Install the field APK on the emulator and run the flows on it, as in [Field tests](release.md#field-tests).

### Install and update

1. Fresh install: the onboarding starts, in the device language.
2. Update over the previous release with data: the data is kept, and the [migration checks](testing.md#storage) (items 6 and 7) pass when the schema changed. A new note saves and is still there after a restart. When OpenSSL changed, an error report reads its new version on the `Cipher library` line, and a copy of the old database put at the backup's name is restored ([0058](../decisions/0058-openssl-build.md)).
3. Installing an older release over this one is refused by Android; uninstalling erases everything.

### Startup

1. Cold start: the splash is violet, with the black symbol of the mark, whole and centered, and on an iPhone the name under it. Then the first screen comes, with no blank frame. With the lock on, on an iPhone at the default text size, the lock screen shows the same mark at the same size, higher.
2. In airplane mode: a first launch and a relaunch work ([Testing](testing.md#storage), item 10).
3. Low memory: open a note draft and the onboarding halfway, then kill the app from the background with `adb shell am kill org.fnyxgroup.flust`. Both come back as they were.

### Safe mode

No code can trigger it: the app is stopped during the splash twice instead ([0028](../decisions/0028-error-boundaries-and-safe-mode.md)).

1. Turn the app lock on first, so that safe mode is seen to open without it.
2. Do item 12 of [Testing](testing.md#storage) with the production identifier, plus item 11. A release build reaches its first screen quickly, so start and stop it in one command, run twice:

       adb shell 'am start -n org.fnyxgroup.flust/.MainActivity; sleep 0.3; am force-stop org.fnyxgroup.flust'

3. The third launch opens safe mode, without the app lock. "Besoin d'aide ?" at the top shows the numbers, and going back, by the button or the gesture, returns to safe mode. Erasing there asks twice.

### Storage

The encryption, keystore and backup checks of [Testing](testing.md#storage), items 1 to 3 and 5 to 8 (items 4 and 9 are for iOS), plus a migration backup cut short ([0011](../decisions/0011-encrypted-sqlite-storage.md)):

1. With some data in flust, stop it:

       adb shell am force-stop org.fnyxgroup.flust

2. Put a truncated copy of the database at the backup's name. The whole command is quoted, so the redirection runs inside `run-as`, as the app:

       adb shell "run-as org.fnyxgroup.flust sh -c 'head -c 4096 files/SQLite/flust.db > files/SQLite/flust.db.pre-migration'"

3. Launch flust: the data is still there.
4. The backup is gone, and no `-journal`, `-wal` or `-shm` file is left under its name:

       adb shell "run-as org.fnyxgroup.flust ls files/SQLite"

5. The error report lists one `backup-discarded` entry, with no other detail.

### Keystore key gone

With the development build, since `run-as` needs a debuggable build. Clearing the app's data deletes its Keystore key: putting the files back leaves a stored key that nothing can decrypt, as a key that is really lost would ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-25-a-keystore-error-never-loses-the-key)). A Keystore that fails for a while, or a key that is there but broken for good, cannot be caused without root: `patches/jvm-test` covers both.

1. With some data in flust, stop it and copy its keys and its database:

       adb shell am force-stop org.fnyxgroup.flust.dev
       adb exec-out run-as org.fnyxgroup.flust.dev cat shared_prefs/SecureStore.xml > SecureStore.xml
       adb exec-out run-as org.fnyxgroup.flust.dev cat files/SQLite/flust.db > flust.db

2. Clear the app's data, and put both files back:

       adb shell pm clear org.fnyxgroup.flust.dev
       adb shell run-as org.fnyxgroup.flust.dev mkdir -p shared_prefs files/SQLite
       adb shell "run-as org.fnyxgroup.flust.dev sh -c 'cat > shared_prefs/SecureStore.xml'" < SecureStore.xml
       adb shell "run-as org.fnyxgroup.flust.dev sh -c 'cat > files/SQLite/flust.db'" < flust.db

3. Launch flust: the reset screen appears. The stored key is still there, where the unpatched package deleted it. This prints 1:

       adb shell run-as org.fnyxgroup.flust.dev grep -c database-key shared_prefs/SecureStore.xml

4. Stop flust and launch it again. The error log has created a new Keystore key meanwhile, so the stored key now fails to decrypt instead of missing its key: the reset screen is the same, and the command above still prints 1.
5. Tap "Effacer et recommencer" several times quickly, then once a second: it never goes past "Tout effacer ?", where that place is empty, under "Annuler" and "Tout effacer". Do it again at the largest text size, and with taps at the top edge of the button. Erase from there: the onboarding starts. Finish it, stop flust and launch it again: it opens with its data, and the error report in About is empty.
6. Delete both copies from the computer.

### Key that cannot be read

With the development build, since `run-as` needs a debuggable build. The stored keys are given an encryption scheme that expo-secure-store does not know, which it reports as an error, as for a Keystore that fails ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-25-a-way-out-when-storage-never-opens)). Only the Keystore's own part is not covered.

1. With the app lock on and some data in flust, stop it and change the scheme of its keys. The last command prints 2, or 1 when the error log has no key yet:

       adb shell am force-stop org.fnyxgroup.flust.dev
       adb shell "run-as org.fnyxgroup.flust.dev sed -i 's/scheme&quot;:&quot;aes/scheme\&quot;:\&quot;none/' shared_prefs/SecureStore.xml"
       adb shell "run-as org.fnyxgroup.flust.dev grep -c 'scheme&quot;:&quot;none' shared_prefs/SecureStore.xml"

2. Launch flust: the screen asks to unlock the phone, with "Réessayer" alone above an empty place, and "Besoin d'aide ?" at the top, which opens the numbers and comes back. A tap on that place does nothing. Leave flust and come back, then lock and unlock the phone: nothing changes.
3. Tap "Réessayer" several times quickly: it does not move, the screen now says to restart the phone, "Ouvrir le mode de secours" shows under it, and safe mode does not open. With TalkBack on, the new message is read after each retry, and both buttons are found in that order. Before the first retry, TalkBack finds one button only at the bottom. At text scale 2.0 on a small display, such as 750 by 1334 pixels at 320 dpi ([Home](#content-filter-on-the-emulator), item 11), the text scrolls above the buttons, and nothing is cut or covered.
4. Stop flust and launch it again: "Réessayer" is alone. One tap brings the other button back.
5. Stop flust, put the scheme back and launch it: flust asks to unlock, then opens with its data.

       adb shell am force-stop org.fnyxgroup.flust.dev
       adb shell "run-as org.fnyxgroup.flust.dev sed -i 's/scheme&quot;:&quot;none/scheme\&quot;:\&quot;aes/' shared_prefs/SecureStore.xml"

6. Do step 1 again, then open safe mode with quick taps on its button: the erase screen does not open. Safe mode says that the data may still be here. The report asks for the phone's own check first, then lists `key-unavailable`. Erase everything: it asks twice, then the onboarding starts. Finish it, stop flust and launch it again: it opens with its data.

### File of keys that cannot be read

With the development build, since `run-as` needs a debuggable build. Android gives an empty list for a preferences file that it cannot read, which must not pass for a first launch ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-25-a-file-of-keys-that-cannot-be-read)).

1. With some data in flust, stop it, copy the file of its keys, and cut the end off the one on the phone. `ls` shows its size, to compare in the next steps:

       adb shell am force-stop org.fnyxgroup.flust.dev
       adb exec-out run-as org.fnyxgroup.flust.dev cat shared_prefs/SecureStore.xml > SecureStore.xml
       adb shell "run-as org.fnyxgroup.flust.dev sh -c 'head -c 200 shared_prefs/SecureStore.xml > cut && cat cut > shared_prefs/SecureStore.xml && rm cut'"
       adb shell run-as org.fnyxgroup.flust.dev ls -l shared_prefs

2. Launch flust: the screen offers "Réessayer", and no reset. Tap it: the file is still refused, and "Ouvrir le mode de secours" shows under it. Stop flust and launch it again: "Réessayer" is alone. The file still has 200 bytes.
3. Without stopping flust, put the file back, then tap "Réessayer": flust opens with its data. Stop it and launch it again: the data is still there.

       adb shell "run-as org.fnyxgroup.flust.dev sh -c 'cat > shared_prefs/SecureStore.xml'" < SecureStore.xml

4. Stop flust. Leave the file as a write cut short does, with the whole one under the copy's name, then launch flust: it opens with its data, and `ls` no longer shows the copy.

       adb shell am force-stop org.fnyxgroup.flust.dev
       adb shell "run-as org.fnyxgroup.flust.dev sh -c 'cd shared_prefs && mv SecureStore.xml SecureStore.xml.bak && head -c 200 SecureStore.xml.bak > SecureStore.xml'"

5. Do step 1 again, without the copy to the computer, then tap "Réessayer" and open safe mode. Clear the error report, if safe mode offers it: that fails, and the file keeps its 200 bytes. Erase everything: the onboarding starts. Finish it, stop flust and launch it again: it opens with its data.
6. Delete the copy from the computer.

A disk that refuses the write cannot be caused this way: `patches/jvm-test` and `src/data/keystore-failure.test.ts` cover it.

### Erase cut short

With the development build, since `run-as` needs a debuggable build ([0053](../decisions/0053-video-journal-encryption.md)):

1. With some data in flust, stop it and put the marker in place, as an erase cut short leaves it:

       adb shell am force-stop org.fnyxgroup.flust.dev
       adb shell run-as org.fnyxgroup.flust.dev touch no_backup/erase-marker

2. Launch flust: the onboarding starts and, with TalkBack on, says that the data has been erased. Nothing on the screen says it. The marker is gone:

       adb shell run-as org.fnyxgroup.flust.dev ls no_backup

3. Add data and turn a reminder on. Its alarm is listed:

       adb shell dumpsys alarm | grep 'Alarm{.*org.fnyxgroup.flust.dev'

   Run this, which waits on the device for the marker and kills the process as soon as it shows, then erase everything from the settings. A command typed after the last confirmation comes too late on the emulator, where the erase ends before `am crash` has started. `kill -9` from `run-as` ends the process at once and leaves its alarms, while `am force-stop` would cancel them, and hide a reminder that the erase left:

       adb shell "run-as org.fnyxgroup.flust.dev sh -c 'while [ ! -e no_backup/erase-marker ]; do sleep 0.002; done; kill -9 \$(pidof org.fnyxgroup.flust.dev)'"

   List the alarms again: they are all still there, and so is the marker. Then launch flust. It is as new, with no alarm left in the list, and never shows part of the data. If no alarm was left before the launch, the kill came too late to check the reminders: start again.

4. With the filter on, erase everything, and change the font size in the system settings at once: flust ends on the onboarding, and a journey started then is still there after a restart.

### Lock

The wait between attempts ([0024](../decisions/0024-lock-wait.md)), with the lock on:

1. Cancel the system prompt three times: the third shows a 30 second wait.
2. With a wait running, move the clock forward in the system settings: the wait does not get shorter.

The relock after time away ([0023](../decisions/0023-app-lock.md)), with the lock on and a 1 minute delay:

3. Leave flust, lock the phone and let it sleep for more than a minute. On the emulator, `adb shell input keyevent KEYCODE_SLEEP`, wait, then `adb shell input keyevent KEYCODE_WAKEUP`.
4. Before going back to flust, move the date back a day in the system settings. Back in flust, it asks to unlock.

A prompt that is slow, or never answers ([0023](../decisions/0023-app-lock.md#update-2026-12-24-a-system-screen-that-never-answers)), on a real phone, with the lock on and the delay on "Immédiatement":

5. Tap to unlock, leave the prompt on its passcode field for 20 seconds, then type the code slowly: the prompt stays, and flust opens the first time. Do it with a fingerprint enrolled, then without one.
6. Tap to unlock and go to the home screen at once, then come back. When no prompt shows, the button works again after about 5 seconds, and the next tap asks. Do it ten times, and unlock for good after every second try: on Android a prompt closed by leaving counts as an attempt, and the third in a row starts a wait ([0024](../decisions/0024-lock-wait.md#update-2026-12-24-an-attempt-that-never-answers)). Once flust is open, leave it and come back: it asks again.
7. Settings, Tes données, Sauvegarde: tap "Enregistrer la sauvegarde" and go to the home screen at once, a few times. Back in flust, "Aucune sauvegarde n'a été faite." shows, after about 5 seconds when no prompt does, no file is created, and going back works.
8. With "Immédiatement", share the error report from About to a notes app, then come back in less than a minute: flust does not ask to unlock. Do it again and close the sheet without choosing: the same. Then leave flust by the home button and come back: it asks.

What weakens the lock ([0023](../decisions/0023-app-lock.md#update-2026-12-28-what-weakens-the-lock-asks-first)), with the lock on and the delay on "1 min":

9. Settings, "Verrouillage", "5 min": the phone asks. Cancel: "Le délai reste le même." shows and "1 min" stays chosen. Do it again and unlock: "5 min" is chosen. "Immédiatement": chosen at once, nothing asks.

The help on the lock screen ([0027](../decisions/0027-offline-help-resources.md#update-2026-12-28-help-without-unlocking)), with the lock on and the delay on "Immédiatement":

10. Leave flust and come back, then tap "Besoin d'aide ?" twice quickly: the numbers of the phone's region show, no call starts. The country tag opens its list, and another country shows its numbers. The back gesture of Android closes the list, then returns to the lock screen, then does nothing more.
11. Open the help again and tap a number: the dialer opens with it. Come back: the numbers are there. Look at the recent apps on the way, in a release build: the preview shows nothing of flust on Android and is blurred on iOS. Go back and unlock: flust opens where it was.
12. With the help open on the lock screen, tap a reminder: nothing opens until the unlock, then its screen does.
13. Tap to unlock and "Besoin d'aide ?" right after, then cancel the prompt: the help did not open under it. After three of them a wait runs: the help then opens, and the time left is shorter on the way back.
14. At font scale 2.0 and the largest display size, the lock screen scrolls down to "Besoin d'aide ?", each button is whole, and the chevron shows at the bottom until the end. On an iPhone, the same at the largest size of the accessibility settings, with a wait running. With TalkBack or VoiceOver on, the title of the help is read as it opens.

### Reminders

Taps on a notification ([0021](../decisions/0021-local-notifications.md)), with the evening check-in reminder on:

1. Tap the reminder when it comes: flust opens on the check-in, through the lock when it is on.
2. Then leave flust and reopen it from the recent apps: it opens where it was, not on the check-in again.

An update from a version that still had the quote of the day, with that reminder and the evening check-in on: launch flust once after the update. Its alarm at 08:00 is no longer listed (`adb shell dumpsys alarm | grep flust`), the one of the check-in still is, and the settings still show the time of the check-in.

### Reboot

1. With the evening check-in reminder on, reboot the emulator: the reminder still comes at its time.
2. With the lock on and a wait running after failed attempts, reboot: the wait goes on where it was, and does not start again from zero.

### Time

1. Change the time zone in the system settings: reminders keep their wall time, and notes keep the date and time they were written at.
2. Across a daylight saving change (set the date and zone just before one): the streak counts elapsed time, with no hour gained or lost.
3. Set the clock back, then forward: the streak never goes negative, and a lapse in the future is refused with its message.
4. Leave the check-in open across local midnight, then save: it is stored for the new day, and the previous day's check-in is unchanged ([Scenarios](../product/scenarios.md)).

### Permissions

1. Turn the notifications off for flust in the system settings: the reminders screen says so and offers to open the settings.
2. Remove the screen lock with the app lock on: the lock shows as paused, and flust opens without asking.
3. Enroll or remove a fingerprint: the lock row names the new method, and unlocking works.

### Privacy

1. A screenshot of flust is refused, and the recent apps preview is blank.
2. From a cold start (`adb shell am force-stop org.fnyxgroup.flust`, then open flust), open the recent apps during the splash screen: the preview is already blank ([0025](../decisions/0025-screen-privacy.md)).
3. The release check passes on the APK: no `INTERNET` permission and no URL scheme ([Release](release.md)).
4. No URL opens flust ([0035](../decisions/0035-no-url-scheme-in-production.md)). Each of these reports that the intent cannot be resolved, and flust does not open:

       adb shell am start -a android.intent.action.VIEW -d flust://emergency
       adb shell am start -a android.intent.action.VIEW -d exp+flust://emergency

5. On the lock screen, notification texts are neutral and never name the app's purpose.
6. Keyboard learning ([0036](../decisions/0036-keyboard-learning.md)), with Gboard: focus each text field in turn, a note's title and text, the check-in note, and a custom reason and plan in the onboarding and in the settings. Gboard shows its incognito icon on each one. With a field focused, the flag is set, `0x1000000` in the options:

       adb shell dumpsys input_method | grep -o 'imeOptions=0x[0-9a-f]*'

### Accessibility

The text size, TalkBack and Remove animations checks of [Testing](testing.md#accessibility), plus:

1. Run the flows with the largest text: `scripts/e2e-android.sh --font-scale 2.0`.
2. On a 360 point wide screen, every screen fits or scrolls, with nothing cut off.

TalkBack is in Settings, Accessibility, TalkBack. The font scale can be set with `adb shell settings put system font_scale 2.0`, and `1.0` to go back.

### Help

1. A call row opens the dialer with the number, and a text row the messages app. Nothing is dialed or sent.
2. On a device without a phone app, such as a tablet emulator, the row shows the number to dial by hand.
3. Countries: the tag of the country, at the top right, lists the countries in alphabetical order in French, then in English after switching the language, with "Autre pays" last. Mexico shows the Línea de la Vida and 911, and its call row opens the dialer with 800 911 2000. Chile shows *4141 without a button, and TalkBack or VoiceOver reads its star as a word. With the phone's region set to Germany, the screen opens on Germany.
4. Low mood card: check in with a mood of 1 or 2 on three days in a row, by setting the date forward in Settings, System, Date and time, with the automatic time off. Home shows the card first, over the date: the suggestion to talk to someone, the emergency line, "Numéros d'aide" and the close button, all of it without scrolling, on the smallest phone at hand too. It opens the help screen, and closing it hides it until the next day. At font scale 2.0 and the largest display size, "Numéros d'aide" comes first in the card and shows without scrolling, and nothing in the card is cut or breaks inside a word. The layout matrix does not show it, since three days of check-ins cannot be made in one run ([0050](../decisions/0050-layout-matrix.md)).

### Trusted person

On an Android phone with a SIM card, with your own second number or someone who agreed ([0075](../decisions/0075-trusted-person.md)):

1. Settings, "Personne de confiance": type a name and a number with spaces. The keyboard offers no contact, and Gboard shows its incognito icon. Save: the settings show "Ajoutée", without the name.
2. Urge screen, "Parler à quelqu'un": the 3114 comes first, then "Ta personne de confiance". "Écrire à" opens the messages app with the number and "Salut, tu as un moment ? J'aimerais te parler.", whole, with its accents once you have written a text with some. Nothing is sent. Do it with Google Messages, Samsung Messages and another app at hand. The same from an exercise.
3. "Ou appeler" opens the phone app with the number, and nothing is dialed.
4. A number typed with `+33` and one with `0033` reach the same person.
5. With the lock on, "Besoin d'aide ?" on the lock screen shows no name and no section for them.
6. On a device without a messages app, the line gives the number.
7. Share the error report after step 6: it holds neither the name nor the number.
8. Export the data: the file does not have the name. Make a backup, remove the person, restore: they are back.
9. TalkBack: the row reads "Écrire à Léa. Ton message est prêt. C'est toi qui l'envoies.", then its hint. The reason of a refused number is read at once.
10. Font scale 2.0 and the largest display size, in both themes: no word of the help or of the screen is cut, and with the keyboard open each field can be read.
11. Urge screen, with a plan and a reason: "Écrire à" is between them and opens the same message. "Masquer" leaves no name on the screen, and "Afficher" brings it back. Leave and open the screen ten times: it never moves down as the plans come. With TalkBack or VoiceOver, "Idées noires ? Parler à quelqu'un" says in its hint that the trusted person is there, and no longer does once they are hidden or removed.

### Languages

1. French, English, Spanish and German: every screen reads in the chosen language, and no word is cut, German first, which runs the longest.
2. With "Device language" chosen, change the phone's language while flust runs: flust follows it ([Scenarios](../product/scenarios.md)).
3. Times, in each language, with the phone on a 24 hour then a 12 hour clock: the reminders value and time chips, a note's date and the lapse time. French on 24 hours reads "21 h" and "21 h 14", the others "21:14", and a 12 hour clock the platform's own, "9:14 PM" in English. Unit tests format times with Node's locale data, which can differ from the phone's.

### Light and dark themes

Tests cover the colors, the setting and a change of theme on each screen. These steps cover what the system draws ([0064](../decisions/0064-light-and-dark-themes.md)). Run them on a recent Android and on an iPhone.

1. A new install on a light phone, then on a dark one: the splash is violet, then the welcome screen has the same violet with dark icons in both system bars, with no light or dark flash from the tap on the icon to that screen. During the splash, the icons are dark up to Android 12L, and can be white from Android 13, where the system chooses them ([0064](../decisions/0064-light-and-dark-themes.md#update-2026-12-30-a-violet-splash)). The step after it, and the system bars there, have the dark theme. On a light then a dark iPhone, note whether the icons of the status bar turn white over the splash, and for how long.
2. With "Clair", a cold start on a light then a dark phone: the splash is violet, then the first screen is light, with dark icons in the status bar and no other flash. With the lock on, the first screen is violet, with dark icons in both bars, and the light screen comes after the unlock. The same on Android 12 or 12L, where the system sets the bars again as the splash goes away.
3. With "Comme le téléphone", a cold start on a light then a dark phone: the splash is violet, then the first screen and both system bars match the phone, with no dark screen of flust before a light one.
4. With "Comme le téléphone", write a few words in a new note, then change the phone's theme from the quick settings: the screen changes, the words and the keyboard stay, and the note is not saved or lost. On iOS, the keyboard takes the theme too.
5. With "Comme le téléphone" and the lock on, change the phone's theme on the lock screen, then with flust in the background past the delay: flust stays locked, violet with dark icons in both system bars, and the recent apps show nothing of it. Once unlocked, and on the help opened from the lock screen, the colors and the bars are those of the theme.
6. Choose the theme the phone does not have: every screen, both system bars and the option sheets match flust. On Android, the file dialogs of a backup belong to the system and follow the phone.
7. With that choice, change the font size in the phone's settings, then come back: the chosen theme is still there, system bars included. On Android, do it with "Clair" too: the icons of the status bar stay dark. Do it again from the urge screen, several times, going back to flust at once: it never says that it cannot open the data ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2027-01-01-a-connection-waits-for-the-one-that-is-writing)).
8. With "Clair" on Android, open and close the keyboard in a note, and go through a few screens: the dark window behind flust does not show.
9. With "Comme le téléphone", let the phone change at sunset, or move its clock with a schedule on, with flust open: flust follows it.
10. On a light phone, safe mode (see above) is dark, bars included.
11. Erase everything with "Clair": the welcome screen is violet, and the step after it dark.
12. On Android, with "Comme le téléphone" and the filter on, swipe flust away, change the phone's theme, then reopen flust: it has the new theme from its first screen. Do it again the other way round, then change the theme with flust open. Reopen it with the lock on too, and note whether a dark moment shows between the violet splash and the first screen.

### Titles and numbers

Tests measure the fonts, but not how each platform draws them ([0065](../decisions/0065-ondes-typography.md)). On an Android phone and an iPhone, at the default text size and at the largest:

1. Titles, such as those of a lapse, of a new plan and of the welcome screen: no letter is cut under "p", "g" or "j". Nothing is cut above the "É" of a new rank, "Écume".
2. Home with 9, 99, 100 and 1000 days, and at 23 hours: the number and its unit stay on one line, and the "j" and the last "s" of "jours" are whole, with clearly more room between the date and the number than between two lines of text. The same with "7 heures", and in the first minute after a lapse.
   Log a lapse at the default text size, on a phone from 780 points tall: "C'est bien de l'avoir noté. Annuler l'écart" shows on one row between the wave and the rows, the wave is lower unless the screen is tall enough for its full height with the line, nothing scrolls and "Comment ça va aujourd'hui ?" is whole. Set the date to the next day: the line is gone, the wave has its height back, and the rows have not moved. On a very tall screen, where the wave keeps its full height, the date, the number and the wave go down by half the height of the line instead.
3. The French language, at a text scale of 2.0 on a 360 point screen: no title breaks inside a word.

### Icons and controls

Tests check the roles, the states and the contrasts, but not the drawing ([0066](../decisions/0066-lucide-icons.md)). On an Android phone and an iPhone, in both themes:

1. Icons are sharp and have the same stroke in the tab bar, a row of the settings, a button that shares, a tag and a chosen chip. The arrow of the back button lines up with the title under it.
2. TalkBack and VoiceOver read the label of a button that has an icon, and nothing for the icon. A field with a label above it is read once.
3. Focus each field of the backup screen, then the note of the check-in: the outline gets thicker and violet, and nothing moves. The keyboard's key goes from the first passphrase to the second. Showing the passphrases keeps the focus and the text.
4. Choose a chip, a segment, a choice of a list and a mood, with the phone's grayscale mode on: what is chosen can still be told.
5. In a list of choices where the last one is written, such as a new reason, a tap anywhere on that card opens the keyboard, and the mark follows. Do the same for the reason of the first steps, under its seven cards, for the action of the plan, there, in "Raisons et plans" and after a lapse, and for the note of the check-in, on an iPhone too: the field comes above the keyboard, and with a text of several lines, so does its last line.
6. On the smallest screen, at a text scale of 2.0: the main button of each screen is on screen or reached by scrolling, and the button that shares the error report no longer shows its icon.
7. A quick double tap on "J'ai eu un écart", on a row of the settings and on a note: one screen opens, and one back leaves it. The same on "Continuer" and "Plus tard" in the first steps, on the back button of the help opened from the urge screen, and on "Retirer cette raison": one step, one screen, and the sheet stays open. Then tap at your own pace, a help number first: no tap is lost. Right after a screen opens, a scroll begun at once goes on, and a tab answers at once. With TalkBack and VoiceOver, a double tap works on each of them.
8. On the smallest phone at the largest text size, open the keyboard on each passphrase field: the field and the main button both show, on Android and on iOS. The eye at the end of a field shows and hides both passphrases without closing the keyboard.
9. Open each screen of the settings, then a reason and the check-in: the title is at the same height on all of them. While a long screen scrolls, no bar shows over its texts, a note and a sheet at the largest text size included.
10. On a phone with a code and no face or finger, Verrouillage says "Verrouiller avec le code" with nothing under it.

### Journal and check-in

Tests cover the roles, the texts and the size of a title, but not how each platform draws and moves a field. On an Android phone and an iPhone, in both themes:

1. The list with a note of the 1st and one of the 30th: no figure is cut at the top or at the right, and the month fits under them. TalkBack and VoiceOver read a row once, with its date in words.
2. In a new note, write a title that goes from one line to six, with an emoji, then by dictation: it wraps at the same size, no letter is cut, and its last line stays above the prompts, at the default text size and at the largest. The return key goes to the text. A title pasted with a line break shows a space. Once saved, the note opens with the whole title, in a smaller size.
3. Write a long text in a saved note: the last line stays above the prompts, at the default text size and at the largest. With the keyboard open, then after Back has closed it on Android, scroll to "Supprimer la note": the screen stays there. Select from the last word up to a line out of view: the screen does not go back to the end.
4. A tap in the empty space under a short text opens the keyboard at its end.
5. On an iPhone, write at the end of a long note, close the keyboard, scroll up and tap in the middle of the text: the screen stays on the place of the tap. Then tap a prompt: the end of the note shows, with the starter and the cursor after it.
6. On an iPhone, with the keyboard open in a long note, scroll to "Supprimer la note", tap it, then "Annuler": write down where the screen stays, and whether the keyboard comes back.
7. Choose each mood: nothing moves when its number shows. The note of the check-in grows with its lines.
8. Write a note in the check-in, then leave with the back button, with Android's back and with the gesture of each system: a sheet asks each time, and "Continuer à écrire" keeps the text. Do the same with an action written on the lapse screen. With only choices made, both close at once.

### Content filter on the emulator

These run on the production APK of [Release](release.md#local-production-build), installed with `adb install -r android/app/build/outputs/apk/release/app-release.apk`. The `adb` commands use `org.fnyxgroup.flust`. Steps 2 and 3 need the development build, which has the measure of the lists and the filter's log. The measurements on a real phone, a network that blocks port 853 and an app that queries a resolver directly belong to the field tests of lot 4.

1. A fresh install: the onboarding shows "Un filtre contre le porno" after the plan, with the disclosure in full. "Plus tard" goes on to the start, and Settings, Filtre reads Désactivé.
2. Development build: Filtre, Mesurer les listes: 303,892 domains, 2,671 KB. Write down the load time and the cost per name. Before the filter starts, the second line says the tunnel has not started. Turn the filter on and measure again: the second line gives the last start's total, then its lists, certificates and tunnel. Turn Strict YouTube on and measure: the lists read as already loaded, and the start is shorter. The third line names the resolver in use: Quad9, or DNS.SB from France, and no resolver while the filter is off.
3. Development build: the Filtre row and screen work as in production, with the measure at the bottom. Turn the filter on, then off: `adb logcat -d -s FlustFilter` shows `Tunnel stopped: stopped`, and nothing else from the filter. On the production APK, the same command shows nothing.
4. Turn the filter on from its screen: the disclosure sheet shows first, then Android's VPN dialog. After OK, the state reads "Le filtre est actif.", and the key icon shows in the status bar. Then, with TalkBack on, on an install that has not given the consent yet, tap a reminder in the shade while Android's dialog is open, and note whether the dialog closes. If it does: a check-in reminder opens over the filter screen, and "Sans ton accord, le filtre ne peut pas démarrer." shows once the check-in is closed; another reminder, such as the one of the evening for the hard moments, opens home, and the sentence shows when the filter screen is opened from the settings. It may also show for an instant before the reminder's screen opens. Stay on the filter screen for a few seconds, then leave it and open it again: the sentence is gone. Note when TalkBack reads it, and how many times.
5. Blocking: `adb shell ping -c 1 pornhub.com` and `www.pornhub.com` answer `unknown host`, and Chrome shows `ERR_NAME_NOT_RESOLVED`. `cloth-off.io` and `janitorai.com` too. `adb shell ping -c 1 wikipedia.org` and `character.ai` resolve, and Wikipedia loads in Chrome.
6. SafeSearch: `adb shell ping -c 1 www.google.com` resolves to `forcesafesearch.google.com`'s address, and a Google search shows SafeSearch locked on. `www.bing.com` resolves to `strict.bing.com`'s address and `duckduckgo.com` to `safe.duckduckgo.com`'s, as do `noai`, `html`, `lite`, `beta`, `next`, `ac`, `i`, `r`, `news`, `tor` and `store` under `duckduckgo.com`. In Chrome, a search on `noai.duckduckgo.com` shows safe search locked on strict. A search on `html.duckduckgo.com/html/` and on `lite.duckduckgo.com/lite/` still gives results, without those that the main site hides. The bare `html.duckduckgo.com` opens the usual home page, and a search typed there shows safe search locked on strict. `search.brave.com` resolves to `forcesafe.search.brave.com`'s address, and in Chrome it opens `safe.search.brave.com`, with safe search locked on strict in its settings. `noai.search.brave.com` answers `unknown host`. `www.ecosia.org` resolves to `strict-safe-search.ecosia.org`'s address, and an Ecosia search shows safe search locked on strict, from `ecosia.org` too. `www.youtube.com` resolves to `restrictmoderate.youtube.com`'s address.
7. Strict YouTube, at once: resolve `www.youtube.com` once, then turn Strict YouTube on, and resolve it again right away: it gives `restrict.youtube.com`'s address, not the cached one. `adb shell dumpsys connectivity | grep -i -A3 'VPN'` shows the other fake DNS address, `10.111.222.3` or `.2`, after each change.
8. Strict mode: `dns.google`, `dns.quad9.net`, `dot.sb`, `doh.sb`, `cloudflare-dns.com`, `dns.nextdns.io`, `dns.adguard-dns.com` and `use-application-dns.net` answer `unknown host`, while other names still resolve.
9. Chrome's secure DNS: in Chrome, Settings, Privacy and security, Use secure DNS, choose a custom provider `https://dns.google/dns-query`. Browsing in Chrome stops. The filter screen's help line says how to fix it; set it back to Automatic and pages load again.
10. Private DNS: Settings, Network and internet, Private DNS, Automatic: names still resolve without delay, blocked ones stay blocked. Hostname `dns.google`: within two seconds the filter screen reads that the filter does not protect, with the Private DNS reason and "Ouvrir les réglages", which opens the network settings, and home shows the "Filtre inactif" chip at the top. Set it back to Automatic: both go back to normal.
11. Home at 720 points: on an emulator 720 points tall (a 1440 by 750 pixel screen at 320 dpi, `adb shell wm size 750x1440` and `adb shell wm density 320`), home with the chip does not scroll. `adb shell wm size reset` and `adb shell wm density reset` after.
12. Delay, then confirm: turn the filter off. The title reads "Le filtre reste actif", the numbers count down from 20 min each second, without moving sideways, and the filter still blocks. TalkBack reads the time in whole minutes, and does not speak each second. Wait 20 minutes with the screen off for part of it: "Tu peux confirmer pendant encore" shows over 10 min, with "Confirmer" over "Annuler la demande", which has not moved. In the last minute, TalkBack says once that less than a minute is left. As the request starts, it says that you asked to turn the filter off. Confirm in the sheet: the key icon goes away and `pornhub.com` resolves.
    Then turn the filter on, ask again, tap a reminder, open the filter's screen again and cancel. Go back to the first screen: the request is gone there too, also after `adb shell am force-stop org.fnyxgroup.flust`.
13. Expiry: turn the filter on, ask to turn it off, wait 31 minutes away from flust, then open it: the request is gone and the filter is on.
14. Clock changes during the wait: `adb root`, ask to turn the filter off, then `adb shell date 010100002030` (forward) and `adb shell am force-stop org.fnyxgroup.flust`; open flust: the wait has not moved. Set the date back with `adb shell date` to the real time, or turn automatic time back on.
15. Reboot during the wait: ask to turn the filter off, wait 2 minutes, `adb reboot`, wait 5 minutes, open flust: the wait left is about 18 minutes minus the time since boot, never less.
16. Strict YouTube's delay: turning it off waits like the filter, and its switch stays on until confirmed.
17. Nothing about the lookups is logged: `adb logcat -d | grep -i -E 'pornhub|wikipedia'` finds nothing from flust.
18. Always-on: the "VPN permanent" row opens Settings, Network, VPN, where flust's gear offers Always-on VPN and Block connections without VPN. Until always-on is on, the filter screen says to leave the second one off. Turn both on: sites stop loading in Chrome, the filter screen reads "Android coupe Internet sur ce téléphone.", with "Ouvrir les réglages", which opens the VPN settings, and home "Filtre à régler". Turn the second one off: sites load again, and the state goes back to normal.
19. Force stop: `adb shell am force-stop org.fnyxgroup.flust` removes the key icon. Open flust: the filter comes back on.
20. Foreground: with the filter on, `adb shell dumpsys activity services org.fnyxgroup.flust | grep isForeground` reads `isForeground=true`, with `types=0x00000400`, the `systemExempted` type, on Android 14 and later.
21. Swipe from recents: open flust, then swipe it away from recents. The key icon stays and `pornhub.com` does not resolve. Do it again with "Close all" in recents.
22. Kill: `adb shell am crash org.fnyxgroup.flust` ends the process, as a manufacturer's kill does, on images where `adb root` is refused. On the API 37 emulator, Android did not restart the service after it: the key icon goes away and `pornhub.com` resolves until a restart job runs.
23. Restart jobs: with the filter on, `adb shell cmd jobscheduler get-job-state org.fnyxgroup.flust 4606978` reads `waiting`, the periodic job. Kill flust as above, then `adb shell cmd jobscheduler run -f org.fnyxgroup.flust 4606978`: within two seconds a new pid shows in `adb shell pidof org.fnyxgroup.flust`, the service is in the foreground again and `pornhub.com` does not resolve, without opening flust. After a swipe from recents, `adb shell dumpsys jobscheduler | grep 4606977` shows the one-off job started and stopped a few seconds later. In the development build, `adb logcat -d -s FlustFilter` shows `Restart: job-periodic start accepted`, then `Restart: tunnel running after job-periodic`. Once the filter is off, `get-job-state` finds no job.
24. Notifications refused: with the notification permission denied (`adb shell pm revoke org.fnyxgroup.flust android.permission.POST_NOTIFICATIONS`), turn the filter on: no notification shows, the service is still in the foreground as above, and the filter blocks. flust never asks for the permission on the filter screen.
25. Notification allowed: grant the permission (`adb shell pm grant org.fnyxgroup.flust android.permission.POST_NOTIFICATIONS`) and open flust. A silent notification, "Actif en arrière-plan", shows under the channel "Service en arrière-plan", and nothing of it shows on the lock screen. Switch flust to English in its settings: both read in English at once, "Running in the background" and "Background service". Kill flust and run the periodic job as above, or reboot, without opening flust: the notification keeps the language chosen in flust.
26. Channel off: turn the "Service en arrière-plan" channel off in Android's settings for flust. The notification goes away, the service stays in the foreground and the filter blocks. Kill flust and run the periodic job as above: it comes back in the foreground, still without a notification. On Android 14 and later, swiping the notification away also keeps the filter.
27. Reboot, without always-on: with the filter on, `adb reboot`, then, without opening flust, `adb shell ping -c 1 pornhub.com` answers `unknown host` within a few seconds of the end of the boot: write down how long it took. Then disconnect the VPN in Settings, Network, VPN, and reboot at once: the filter is back after about 45 seconds, since it waits 30 seconds for another VPN. If Android refused the start, flust reads that the filter did not resume at startup, not an error, and opening it brings the filter back.
28. Turned off in the system: disconnect the VPN in Settings, Network, VPN. The filter screen reads "Le filtre a été coupé dans Android ou par un autre VPN.", with "Réactiver le filtre", which brings it back without a dialog. Disconnect it again, close flust from recents and open it: the filter is back by itself.
29. Another VPN: with the filter on, install a second VPN app and connect it. `adb shell dumpsys connectivity | grep -A3 'VPN'` shows whose VPN is up. The other VPN stays connected through each of these:
    - The filter screen, open for a minute, reads "Un autre VPN a pris la place.", and home "Filtre inactif".
    - Turn Strict YouTube on: its switch stays on, and the state does not change.
    - Close flust from recents, wait 20 seconds, and open it again.
    - `adb shell cmd jobscheduler run -f org.fnyxgroup.flust 4606978`, the periodic job.
    - `adb reboot`, with the second app set to connect by itself at boot: a minute after the phone is up, its VPN is there and flust's is not. If the second app takes more than 30 seconds to connect, flust starts first, then gives way: note it.

    Then "Réactiver le filtre": the other VPN disconnects and the filter is back, without the disclosure or Android's dialog, since the consent still holds. Connect the other VPN again, disconnect it in its own app, and run the periodic job: the filter comes back. With the second app still set to connect at boot, `adb reboot` while the filter has the place: note which one has it after a minute, and whether the other says so. On a phone with a work profile, with a VPN connected in that profile only: the filter runs and says that it protects.

30. Licenses: About, Licences shows two groups. Listes du filtre: ShadowWhisperer (Unlicense), Sinfonietta and 4skinSkywalker (MIT) and aegis (CC0-1.0). Bibliothèques de l'app: the libraries with their version and license, from `@expo-google-fonts/inter-tight` to `Zstandard`. A tap on a row shows its text, another hides it, and TalkBack reads whether it is expanded.
31. The release check passes on the production APK: `scripts/check-android-release.sh android/app/build/outputs/apk/release/app-release.apk` lists `INTERNET`, `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_SYSTEM_EXEMPTED`, and the filter's VPN service.
32. Settings that are lost: on the development build, whose files `run-as` can reach, with the filter on, Strict YouTube off and a request to turn the filter off waiting, `adb shell am force-stop org.fnyxgroup.flust.dev`, then `adb shell "run-as org.fnyxgroup.flust.dev sh -c 'head -c 64 /dev/zero > no_backup/filter-config'"`. Open flust: home shows "Filtre inactif", and the filter screen "Le filtre ne protège pas." with "Activer le filtre", never "Le filtre est désactivé.". The request is still there. Turn the filter on: Strict YouTube is on too, and both stay on after a force stop and a new launch.
33. Settings that are lost, with always-on: with flust as the always-on VPN, damage the file as above and `adb reboot`, without opening flust: `adb shell ping -c 1 pornhub.com` answers `unknown host`. Open flust: the filter and Strict YouTube read as on, and a request to turn Strict YouTube off works after its wait.
34. Settings that cannot be read, but are not lost: no command makes the Keystore fail. On the development build, with flust not the always-on VPN, the filter on, Strict YouTube off, and flust stopped with `adb shell am force-stop org.fnyxgroup.flust.dev`, make the file unreadable: `adb shell run-as org.fnyxgroup.flust.dev chmod 000 no_backup/filter-config`. Open flust: "Le filtre ne protège pas.", with "Activer le filtre". Turn it on: Strict YouTube reads as on. Turn it off: the wait runs, and after the confirmation the key icon goes away and the first line is back. Turn it on again, then make the file readable, with `chmod 600` in the same command: within about a minute, Strict YouTube reads as off again and the filter stays on, without ever reading as off. Then stop flust again, make the file unreadable again, open flust, turn the filter on, then off with its wait. Make the file readable with the filter screen open: within a few seconds it reads that the filter is off, which is now saved. Leave flust, force stop it and open it: the filter stays off. A force stop or a swipe from recents before that read loses the off, and the filter comes back when flust opens ([0047](../decisions/0047-filter-foreground-service.md#update-2026-12-25-settings-that-cannot-be-read)).
35. The key of the settings gone: on the development build, with the filter on, copy the settings with `adb exec-out run-as org.fnyxgroup.flust.dev cat no_backup/filter-config > filter-config`. Then `adb shell pm clear org.fnyxgroup.flust.dev`, which also deletes the key, and put the file back with `adb shell "run-as org.fnyxgroup.flust.dev sh -c 'mkdir -p no_backup && cat > no_backup/filter-config'" < filter-config`. Open flust and finish the onboarding with "Plus tard" at the filter: home and the filter screen read as in step 32. Turn the filter on: Strict YouTube is on too, and both stay on after a force stop and a new launch. On Android 17, the VPN consent outlives the clearing, so it is not asked again. Delete the copy. This checks what the screens say, not how the key is looked up: `KeystoreSealTest` covers that.
36. No resolver answers: on an emulator image that allows `adb root`, with the filter on, block the resolvers both ways with `adb shell "iptables -I OUTPUT -p tcp -m multiport --dports 853,443 -j DROP; ip6tables -I OUTPUT -p tcp -m multiport --dports 853,443 -j DROP"`, then open a site in Chrome. Within about 25 seconds, the filter screen reads "Le filtre ne reçoit pas de réponse.", with "Ouvrir les réglages", and home, opened again, "Filtre sans réponse". `pornhub.com` still answers `unknown host`. Remove the rules, with `-D` in the place of `-I`: with the filter screen open, it protects again within about 10 seconds, and a site opens. Where root is refused, as on the Play images, turn Wi-Fi off and start the emulator with `-http-proxy http://127.0.0.1:PORT`, towards a small `CONNECT` relay on the computer that stops answering for ports 853 and 443: the mobile data goes through it, and Wi-Fi does not.
37. The same with a clock set back: block the resolvers both ways, `adb shell date` to yesterday, wait 2 minutes, remove the rules, then ask for a site: it opens within about 10 seconds. Turn automatic time back on.
38. No network: `adb shell cmd connectivity airplane-mode enable`. The filter screen reads "Pas de réseau." within about 15 seconds, and home shows no tag for the filter. Do it from a Wi-Fi with the mobile data on too: it never advises to sign in to the Wi-Fi. `disable`: once the network is back, both read as on within a few seconds.
39. On a phone, with a Wi-Fi that asks to sign in on a page: connect without signing in. The page opens, and the filter reads as without an answer meanwhile. Sign in: sites open within a few seconds. Note both times.
40. Battery: on a phone, on a network that blocks port 853, for an evening with the screen off, note what Android's battery screen says of flust, next to an evening on another network. Do it on a network that blocks the resolvers on port 443 too, if there is one.
41. SafeSearch on the other names: in Chrome, search for images on `https://www2.bing.com`, `https://www4.bing.com`, `https://ipv4.google.com` and, on an IPv6 network, `https://ipv6.google.com`: the SafeSearch setting is locked or absent, as on `www.bing.com` and `www.google.com`. On a phone with Edge, note whether its search still works.
42. Second profile: on a phone with a work profile or Secure Folder, open a blocked name in a browser of that profile: it opens, as the filter screen says.
43. Home after the onboarding: a fresh install, the filter turned on in the onboarding, "Commencer". Without leaving home, connect another VPN and come back to flust: home reads "Filtre inactif" within two seconds. Erase everything, go through the onboarding and do it again.
44. Port 853 blocked: on Android 10 or later, as in step 36 with port 853 alone. Leave the network and come back, or turn the filter on, then open a site at once: it opens within about 5 seconds, and the next ones without a wait. The filter screen says that it protects and home "Filtre actif". On the development build, the measure names a resolver followed by "(HTTPS)", which is DNS.SB in France. `pornhub.com` answers `unknown host`, and SafeSearch stays on. In Chrome, `https://dns.quad9.net/dns-query` and `https://1.1.1.2` do not open. Unblock the port: within 30 seconds to 10 minutes, or at once after airplane mode, the measure names the resolver without "(HTTPS)", and no site fails to open meanwhile. On Android 7 to 9, step 36 with port 853 alone gives the state without an answer.

### Backup key

On an ARM phone, with USB debugging on, and on every release that changes OpenSSL or the NDK:

1. `scripts/argon2-check.sh` passes its four vectors and prints the time of five derivations of a backup key, on one thread then on four. Write down the phone, its Android version and the times ([0054](../decisions/0054-encrypted-backup.md)).

### Backup

With the development build, on the emulator or a phone, with test data:

1. Settings, Tes données, Sauvegarde. With an 11 character passphrase the button stays disabled and the line reads "Encore 1 caractère.". With a confirmation that differs, a line says the two are not the same.
2. With the app lock on, "Enregistrer la sauvegarde" asks for the phone's code first. Cancel: "Aucune sauvegarde n'a été faite." shows and no file is created. Try again with the code.
3. The "save as" dialog opens with `flust-AAAA-MM-JJ.flustbackup`. Close it: the screen comes back with its fields and no line, and no file was created.
4. Save in Documents: "Sauvegarde enregistrée" names the file. A second backup with the same name in the same folder is numbered, and the screen gives the new name.
5. Push a file larger than a backup, `head -c 5000 /dev/urandom > old.flustbackup` then `adb push old.flustbackup /sdcard/Documents/`, choose it in the dialog and replace it: `adb shell ls -l /sdcard/Documents` shows the size of a backup, and the file opens as in step 7.
6. flust has no lasting access: in `adb shell dumpsys activity permissions`, the app's package holds only the saved files, each with `persisted=0x0`, and no `tree` on a folder.
7. Pull the file with `adb pull` and open it outside flust with Node's `crypto.argon2Sync` and AES-256-GCM, following 0054: the JSON holds the ten tables and only the language, the theme, the breathing rhythm, whether the plans and reasons are hidden, the trusted person when there is one, the low mood day, the reminders, the answers to the suggested ones and the lock among the settings ([0054](../decisions/0054-encrypted-backup.md)). A wrong passphrase fails.
8. On the production APK, steps 3 and 4 again.
9. Delete the test files from Documents.

### Check a backup

With the development build, on the emulator or a phone, with the backup of the [Backup](#backup) section in Documents and its passphrase:

1. Settings, "Tes données", "Vérifier une sauvegarde": nothing is red. With the app lock on, "Choisir le fichier" asks for the phone's code first; cancel shows "Aucune sauvegarde n'a été vérifiée.".
2. Close the "open" dialog: the screen comes back as it was. With a wrong passphrase, "La phrase de passe ne correspond pas, ou le fichier est abîmé.".
3. Change the language after the backup, then check it with the right passphrase: "Sauvegarde vérifiée", with the day it was made. "Terminé" goes back to "Tes données", and the language, the streak and the journal are the ones of the phone, also after a force stop and a new launch.
4. `adb shell run-as org.fnyxgroup.flust.dev ls files/SQLite` lists `flust.db` only.
5. Check it again and stop flust with `adb shell am force-stop org.fnyxgroup.flust.dev` while the button reads "Vérification en cours": the next launch opens the data of the phone, and step 4 still holds.

### Restore

With the development build, on the emulator or a phone, with the backup of the [Backup](#backup) section in Documents and its passphrase:

1. Settings, "Tes données", "Restaurer une sauvegarde": a red card says everything will be replaced. With the app lock on, "Choisir le fichier" asks for the phone's code first; cancel shows "Rien n'a été changé.".
2. The "open" dialog lists every file. Close it: the screen comes back as it was.
3. Push a text file, `adb push notes.txt /sdcard/Documents/`, and a cut backup, `adb shell "head -c 400 /sdcard/Documents/flust-AAAA-MM-JJ.flustbackup > /sdcard/Documents/cut.flustbackup"`. The text file reads "Ce fichier n'est pas une sauvegarde flust", the cut file "La phrase de passe ne correspond pas, ou le fichier est abîmé", and nothing changed.
4. Change the language after the backup, then restore with a wrong passphrase: refused, nothing changed. With the right one, a sheet asks "Remplacer tes données ?"; "Remplacer" shows "Restauration en cours", then home with the backup's streak and language.
5. `adb shell run-as org.fnyxgroup.flust.dev ls files/SQLite` lists `flust.db` only. Then, with a backup made with the lock off, turn the lock on with "Immédiatement" and restore it: the lock is still on in the settings, with "Immédiatement".
6. Tout effacer: the welcome screen appears with "Restaurer une sauvegarde". Restore from there: no sheet, and home opens.
   With a backup made with a reminder on, on Android 13 or later: uninstall flust, install it again and restore. Android asks for the notifications once home is open, after the unlock when the lock is on. Allowed, the reminder is on in the settings and its alarm is listed. Do it again and refuse: every reminder is off, and a relaunch does not ask again. Do the same on an iPhone.
7. `adb shell dumpsys activity permissions` shows no persisted access for the chosen file.
8. At the largest text size, with the keyboard open, restore with a wrong passphrase: the line that says why is in view, and stays there if the keyboard closes and comes back, until the field is touched.
9. Delete the test files from Documents.

### Export

With the development build, on the emulator or a phone, with test data that holds a lapse with its details, a check-in, a note and a custom reason:

1. Settings, "Tes données", "Exporter tes données": the amber card says the file is not encrypted. "Exporter" opens a sheet, "Exporter sans chiffrement ?", which says so again, and that the file may sync online. Cancel: nothing happens.
2. With the app lock on, "Exporter" in the sheet asks for the phone's code first; cancel shows "Rien n'a été exporté." and no file is created.
3. The "save as" dialog opens with `flust-export-AAAA-MM-JJ.json`. Close it: the screen comes back as it was. Save in Documents: "Export enregistré" names the file.
4. `adb shell cat /sdcard/Documents/flust-export-AAAA-MM-JJ.json`: indented JSON, the times in local time with their offset, the choices in French, the note and the custom reason as written, and no setting, key or `lock`.
5. Change the language to English and export again: the choices are in English, the names of the fields the same.
6. `adb shell dumpsys activity permissions` shows no persisted access for the saved file.
7. Tout effacer: the screen says that the filter and the app's icon stay. With the filter on and the discreet icon chosen, both are still there once the welcome screen shows, and the exported file is still in Documents. Delete the test files from Documents.
8. On Android, with the lock on "Immédiatement": "Exporter", then stay more than a minute in the "save as" dialog before "Enregistrer". flust asks to unlock, and `adb shell ls -l /sdcard/Documents` shows the file with a size of 0. Unlock: "Export enregistré" shows, and the file has its content.
9. The same, but press the home button on the lock screen instead of unlocking: the empty file is gone from Documents. Back in flust, after the unlock: "flust n'est pas resté ouvert jusqu'au bout. Rien n'a été exporté. Réessaie." Do it again and choose an older file to replace: it is still there, with its old content.

### Statistics

With the development build, on the emulator or a phone, after an onboarding a few days back, a lapse with a place and a context, a check-in with a context, and a visit to the emergency screen held:

1. Parcours, "Statistiques", then the calendar button beside the title: both open the statistics. The calendar shows the current month, the clean days filled in violet, today with a ring in the text color, the day of the lapse with a grey ring, no cross and no red. "23 jours propres en novembre 2026" counts only the filled days.
2. The previous month arrow goes back to the month of the start, then is disabled; the next one stops at the current month. On Android, every filled day and every ring stays round from one month to the other, and so does the day chosen in the calendar of a lapse or of the start, after another one was.
3. "En cours" and "Cumul" give the streak and the total of clean days, the same as home, side by side, then one above the other with the largest font. "Séries": the streak in progress first, in violet, then the one the lapse ended, with its dates.
4. "Envies" reads "Tu as tenu une fois ce mois-ci.", over "En l'espace de 20 minutes, flust ne compte qu'une envie.". Tap "J'ai une envie" then "J'ai tenu" again twice in a row, more than 20 minutes after the first one: it reads "Tu as tenu 2 fois ce mois-ci.". Close another visit with the cross: nothing changes.
5. "Ce qui revient souvent" and "Heures plus dures" say that there is not enough yet; log two more lapses with a context at the same hour and come back: the bars of the contexts and of the hours show, gold, and the hours name the slot. Places wait for three lapses with a place.
6. TalkBack: each day reads "12 novembre, jour propre", the weekday initials are skipped, each bar reads "Le stress, 3 fois".
7. Largest font size: the dates and lengths of the streaks wrap instead of clipping, the calendar keeps seven columns.

### Suggested reminder

With the development build, on an emulator whose date is set by hand, after an onboarding with a start two months back and no reminder on ([0072](../decisions/0072-reminder-suggestion.md)):

1. On four Sundays in a row, set the date to that Sunday at 21:00, open flust, tap "J'ai une envie", then "J'ai tenu". Set the date to the Monday after the last one: under "Heures plus dures", the statistics suggest a reminder on Sundays at 19:30, and say 4 weeks of the last 8. Before the fourth Sunday, there was no card.
2. Log a lapse now: the card is gone. Undo it: the card is back.
3. "Oui, je veux bien": Android asks for notifications, for the first time. Refuse: the card says that they are blocked. "Ouvrir les réglages", allow them, come back: the line is gone. "Oui, je veux bien" again: a line says where the reminder is, and TalkBack reads it.
4. Réglages, Rappels: "Heures plus dures" is on, with its time, which can be changed. Moved to 00:15, its line says the Monday, and back to 19:30, the Sunday. With a screen reader, each time is read with the name of its row. `adb shell dumpsys alarm | grep flust` lists it on the next Sunday. When it comes, its text is "Comment ça va ?" and a tap opens home.
5. Turn it off, then on again: it stays in the list. Come back to the statistics: no card.
6. With flust opened only on a Sunday after its time, `adb shell dumpsys alarm | grep flust` lists the reminder on the next Sunday, and no return message that day.
7. Start again from new data and answer "Non merci": the card goes, and does not come back after a relaunch, nor after a backup is restored on another phone.
8. In both themes, with the largest font size and on a small screen: the texts wrap, both buttons are whole, and the reminder's time goes under its text in the reminders screen.

### Discreet mode

With the development build, on the emulator or a phone, with a reminder on and the filter on:

1. Settings, "Mode discret": the two icons as on the home screen, "flust" checked; "Appliquer" disabled until "Carnet" is chosen.
2. "Appliquer" with "Carnet": flust closes. `adb shell cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER` lists only `DiscreetIdentity`. The app list shows "Carnet" with the notebook; recent apps no longer show flust.
3. Open "Carnet": the lock, if on, then the app, unchanged inside. Recent apps show "Carnet" and the notebook.
4. A reminder: the small icon in the status bar is the grey notebook, and a tap opens the app. The filter's notification, if notifications are allowed, has the notebook too.
5. Erase everything, then go through the onboarding: the home screen still shows "Carnet", and "Mode discret" reads "Activé".
6. Back to "flust": flust closes, the launcher lists only `DefaultIdentity`, and the app list shows flust again.
7. A reminder shown in flust mode, then the switch to "Carnet": the reminder is gone from the shade, and the filter's notification has the notebook.
8. Update: install the APK of the previous release, put its icon on the home screen, then install this one over it. Note whether the launcher keeps the shortcut; the app list must show flust.
9. TalkBack: the two choices read as radio buttons with their name and subtitle.

### Action of the icon

With the release APK, on a phone, and on the launchers at hand ([0073](../decisions/0073-urge-from-the-icon.md)):

1. After an install, before the onboarding ends: a long press on the icon offers nothing of flust's own. Once it has ended: "Respirer", with a grey icon. In English, "Breathe", as soon as the language changes in flust, whatever the phone's.
2. flust closed, then in the background on home: the action opens the urge screen, with nothing else flashing before it, and closing it shows home. Note what the start screen looks like when flust was closed. Recent apps show flust once, and nothing named after the action.
3. flust left on a note with a text not saved, with the keyboard up: the urge screen opens without the keyboard, and closing it shows the note with its text. Again with the question asked by the close button of the note left open: it does not cover the urge screen, and is back after.
4. On the urge screen, then with the help over it: the same urge screen, whose countdown goes on. With a note over it: the note, with its text. The statistics count one visit. The next day, with that urge screen left open: the action opens a new one, at 20:00, and the statistics count two. Again with a note over the old one: closing the new one shows the note, with its text.
5. With the lock on and "Immédiatement", flust closed, then in the background: the lock screen, with "Besoin d'aide ?", then the urge screen once unlocked. Unlock refused, then flust swiped away from recent apps and opened from its icon: home, not the urge screen, also with the filter on. Lock and unlock once more: still home. The statistics count no visit. The action again, then the lock screen left for more than five minutes: home once unlocked.
6. From recent apps after the action, once flust was closed by the system (`adb shell am kill org.fnyxgroup.flust`): no second visit.
7. Drag the action to the home screen. Its small badge is flust's icon. "Mode discret", "Carnet": the long press on the notebook offers "Respirer" once, the badge of the one on the home screen is the notebook, and both work. Back to "flust": the same with flust's icon.
8. Erase everything: the long press offers nothing any more. The one left on the home screen opens the onboarding, and going through it does not end on the urge screen.
9. `adb shell am start -n org.fnyxgroup.flust/.DefaultIdentity --es breathe guess` opens flust on the screen it was on, not the urge screen.
10. With the filter on and flust swiped away from recent apps: the action opens the urge screen.

### Yearly seals

With the development build, on the emulator, a reminder for ranks on, and the date set by hand ([0061](../decisions/0061-yearly-seals.md)):

1. Onboarding with a start 740 days back: one unlock screen, "Nouveau rang", "Océan, an II". Continue: home reads "Océan, an II", the seal mark after it, and "740 jours cumulés sur 1095, puis An III". No second screen follows.
2. Parcours: "Océan, an II", the mark at the center of the emblem, "10 jours cumulés depuis l'an II" and "365 jours" over a bar of the current year, and "Encore 355 jours avant l'an III.". In "Tes 12 rangs", the Ocean cell has the mark.
3. Move the date forward a year: home opens "Nouveau sceau", "Océan, an III", "1105 jours propres.", with the mark at the center of the emblem, on violet in both themes, with dark icons in the status bar and dark navigation buttons from the moment it slides in. Back on home, the bars are those of the theme, and the screen does not show again, nor after closing and opening the app.
4. Log a lapse backdated a few hours, then move the date a year on: no "Nouveau sceau" for six hours after the lapse was logged, then once.
5. The rank reminder comes on the day of the next seal, between 09:00 and 22:00.
6. Make a backup, erase everything and restore it: home reads the same year, and no seal screen shows again.
7. TalkBack: the rank line reads "Océan, an 2", never "an I I"; the seal mark is not read; the seal screen announces "Nouveau sceau, Océan, an 3".

### Video recorder

For the recorder of the video journal, kept as an idea ([0053](../decisions/0053-video-journal-encryption.md)). Run these on a real phone, with the development build and test videos only: the emulator's camera is not real. The release APK cannot be searched, since `run-as` needs a debuggable build. Write down the phone and its Android version.

The leak search, run before a recording, during one, after it, and after a kill in the middle of one. It copies the app's files to the computer and lists those that hold MP4 boxes or H.264 headers, then the files that changed in the app's folders and in shared storage. The last two also catch sound, which has no marker to search for:

    adb shell touch /data/local/tmp/flust-mark    # once, before the first search
    adb shell run-as org.fnyxgroup.flust.dev touch cache/flust-mark    # once too
    rm -rf /tmp/flust-leak && mkdir /tmp/flust-leak
    adb exec-out run-as org.fnyxgroup.flust.dev tar -c . | tar -x -C /tmp/flust-leak
    (cd /tmp/flust-leak && LC_ALL=C grep -rlaP 'ftyp(isom|iso[0-9]|mp42)|moof\x00\x00\x00\x10mfhd|\x00\x00\x00\x01[\x27\x47\x67]' . | sort)
    adb shell run-as org.fnyxgroup.flust.dev find . -type f -newer cache/flust-mark
    adb shell find /sdcard -type f -newer /data/local/tmp/flust-mark

1. First check that the search works: put any MP4 file in the app's cache, and the search lists it. Remove it.
2. The four searches give the same list, and no file of `no_backup/videos` is in it. The only files that changed in the app's folders are the video, the database and small settings files, and only the video grows with the recording. Nothing from flust is in shared storage. During the recording, search several times. Delete `/tmp/flust-leak` at the end.
3. After the kill (`adb shell am force-stop org.fnyxgroup.flust.dev`), open flust: the video is there, marked as interrupted, and plays to its last good second. Write down how much was lost.
4. Call the phone during a recording, and answer: the recording stops and the video plays, up to the call. Do it again and refuse the call.
5. During a recording, lock the phone, go to the home screen, open the recent apps, then open the camera app: each time the recording stops and the video plays. With the app lock on, flust locks as usual.
6. Take the camera permission away in the system settings during a recording: the video is kept at the next launch.
7. Fill the storage until under 200 MiB is free: recording does not start, and says why. Fill it during a recording: it stops under 100 MiB, says why and keeps the video.
8. Record 10 minutes: it stops by itself. The file is under 256 MiB, and the sound still matches the picture at the end. Record 2 minutes in the dark, then check the sound again.
9. A screenshot and a screen recording of the preview are refused in a production build, and the recent apps preview is blank.
10. Refuse the camera, then the microphone: flust explains why, and the text journal still works.

### Video player

For the player of the video journal, kept as an idea, on a real phone, with the development build:

1. The leak search of [Video recorder](#video-recorder), before, during and after playing a video: the same list each time.
2. Seek to the start, the middle and the end, forwards and backwards: the picture and the sound follow, at the right time.
3. An interrupted video plays to its last good second, and seeks.
4. Change one byte of a copy of a video, then cut another: each is shown as damaged, and no wrong picture shows.
5. Unplug headphones, receive a call, lock the phone and leave flust: each time playback pauses. No notification or lock screen control shows.
6. A screenshot and a screen recording of a playing video are refused in a production build.
7. Delete a video while it plays: playback stops, and its file is gone from `no_backup/videos`.
8. With the lock on, let flust relock during playback: playback stops, and the video shows only after unlocking.

### Screen on while breathing

On a real phone, with a release build, since the development build always keeps the screen on ([0068](../decisions/0068-screen-on-while-breathing.md)). Set the phone's own sleep to 15 or 30 seconds:

1. Open the urge screen and do not touch it for two minutes: the screen stays on, without dimming. On Android, `adb shell dumpsys window | grep -c KEEP_SCREEN_ON` gives more than 0.
2. "Écrire", then wait: the phone sleeps as usual. Back on the urge screen, it stays on again. The same with "Parler à quelqu'un".
3. Leave with "Fermer", then wait on home: the phone sleeps. The same after going to the phone's home screen from the urge screen, and on the lock screen of flust.
4. Leave the urge screen open for more than 20 minutes: the countdown stays at "0 min restante", then the phone sleeps.
5. Parcours, "Prendre un moment" and "À lire": the phone sleeps as usual there. In "Respirer", "Relie l'onde" and "Reviens ici", it stays on, and sleeps after 20 minutes without a touch. From "Respirer", open the urge screen with the action of the icon: the screen stays on, and still does once it is closed.

### Breathing rhythms

1. Urge screen: the name of the rhythm is under the title, "Longue expiration" on a new install. It opens a sheet with the three of them, which a tap on one closes.
2. Choose "Carrée" in the middle of a breath: the flower closes in less than half a second, without vanishing or jumping, and a new breath starts, "Inspire" and 4. With "Carrée" already stored, the flower does not blink as the screen opens. The countdown does not move.
3. Leave the screen, stop flust and open it again: "Carrée" is still there. Make a backup, erase everything, and look at the urge screen after the onboarding: "Longue expiration". Restore the backup: "Carrée".
4. TalkBack and VoiceOver: the rhythm is read once as the screen opens, the chosen one and never another before it. The button reads "Rythme, Carrée", each choice reads its name and its line, and the new rhythm is read once the sheet has closed.
5. Phone of 360 by 780 points with the three buttons of the system, default text size, with a plan of three lines: the whole plan is over the buttons without scrolling. At the largest text size, "Idées noires ?" comes before the name of the rhythm.

### Plans and reasons hidden

With a plan of three lines and several reasons, on Android and iOS:

1. Phone of 360 by 780 points with the three buttons of the system, default text size: "Masquer" is at the right end of the line of "Ton plan", in view without scrolling, and so is the whole plan. A tap a little over the word or under it, on the first line of the plan, works too.
2. Tap it: one line is left, "Tes plans et tes raisons" and "Afficher", at the same height. The flower does not move and goes on with its breath. Tap "Afficher": the texts come back where they were. The same once scrolled to the end, where the screen leaves no empty space under the column.
3. Hide them, leave the screen, stop flust and open the urge screen again, from home then with the action of the icon: the texts do not show, even for a moment.
4. Make a backup, erase everything, and look at the urge screen after an onboarding with a reason: it shows. Restore the backup: the texts are hidden.
5. TalkBack and VoiceOver: the button reads "Masquer mes plans et mes raisons". After a tap, "Tes plans et tes raisons sont masqués." is read, the focus is still on the button, and the next element is not a hidden text. The same when they are shown again, with the plan right after the button. "Masquer" said to Voice Access or Voice Control taps it.
6. Largest text size: "Masquer" and "Afficher" are whole, under the label when they do not fit beside it.

### Exercises of the urge screen

"M'occuper" on the urge screen ([0074](../decisions/0074-more-ways-through-an-urge.md)), on Android and iOS, on the slowest phone at hand too:

1. The list, then each exercise: the countdown goes on at the top, and "J'ai tenu" and "Parler à quelqu'un" stay at the bottom. The back button, and the button and the gesture of Android, go to the list, then to the breathing, never to home.
2. "Relie l'onde": tap quickly on several tiles, and several times on one: each turns the right number of quarters, without a jump, and the lines of two joined tiles meet. Finish one: the light runs along the wave, and "Une autre" gives a larger puzzle. On the smallest phone, the puzzle of 5 by 6 can be tapped without a mistake.
3. "Surfer l'envie": drag the slider, tap on it, and drag up and down from it: the first two change the number, the last one scrolls when the screen can scroll. The wave rises with the number: 2, 7 and 10 are clearly different. "Surfer": the ball stays on the top of the wave, with no veil over it and without a jump, never touches the sentence over it, and follows the finger without a delay, up to both edges. While the sentences go by, nothing moves under them, at the largest text size too. Without a finger, the wave and the sentences stop together after 5 minutes, and then `adb shell dumpsys gfxinfo org.fnyxgroup.flust` counts no new frame. A touch starts both again.
4. "Reviens ici": touch the rings, wait for the next sense, skip one, up to "Tu es là.".
5. Open the help from the middle of each exercise and come back, then lock and unlock the phone: the exercise is as it was, and nothing has moved meanwhile.
6. TalkBack and VoiceOver: each title is read as it comes. Finish the first puzzle by ear: a tile that is turned says its new open sides once, not twice, and "Une autre" says that a new puzzle has come. The slider reads its number and changes with a swipe up or down. The sentences are read once each. The rings say whether they are selected.
7. Largest text size, on the smallest phone: everything can be reached by scrolling, and "J'ai tenu" and the help stay in place.
8. Reduce Motion: the tiles turn at once, the wave is still, and the ball goes only where the finger is.

### Prendre un moment

Parcours, "Prendre un moment" ([0074](../decisions/0074-more-ways-through-an-urge.md#update-2026-12-30-a-moment-at-any-time)), on Android and iOS:

1. On a usual phone at the default text size, the flower fills the room between the texts, the two tiles are whole, and nothing scrolls. The flower opens and closes slowly, without a jump, and rests after about a minute. It moves again after a return to the screen.
2. A tap anywhere on the flower opens "Respirer". "Longue", "Régulière" and "Carrée" start a new breath, with their line under them. The flower closes without vanishing, and keeps its size and its place from one to the next, at the largest text size too. The one chosen here is the one of the urge screen, and the other way around: open the urge screen from the icon over "Respirer", choose another one and close it.
3. "Relie l'onde" and "Reviens ici" work as on the urge screen, with "Terminer" at the bottom. "Terminer", the close button, and the button and the gesture of Android come back to "Prendre un moment", never further. A quick double tap on "Terminer" leaves one screen.
4. Light theme: these screens are dark, with light icons in the status bar, from the moment they slide in. Back on "Parcours", the icons are dark.
5. The statistics are the same before and after.
6. The smallest phone, then the largest text size: the flower is smaller, the screen scrolls, and the tiles go one under the other. Everything can be reached, and "Terminer" stays in place.
7. TalkBack and VoiceOver: "Retour", the title, the line, "Respirer" with its hint, then each tile with its name and its line. "Touche la fleur pour commencer" is not read. In "Respirer", the rhythm is read once, and the choices are radio buttons.
8. Reduce Motion: the flower is still, most of the way open.
9. Hold a finger on the flower: it gets dimmer as a whole, and no petal shows through its heart.

### À lire

Parcours, "À lire" ([0076](../decisions/0076-short-texts.md)), on Android and iOS:

1. On a usual phone at the default text size, nothing scrolls while "Ce qu'on sait" is closed, and the titles are at the same height on the four pages. Open, the wave gets lower, and the page scrolls if it has to.
2. Turn the pages with a finger, slowly, quickly, and half of the way and back, then with "Suivant": the place, the dots and the button follow the page, without going back and forth. Two quick taps on "Suivant" never close the reader. "Terminer", the close button, and the button and the gesture of Android come back to "Parcours".
3. A page that scrolls up and down still turns with a sideways swipe.
4. Each wave moves in its own way, slowly, without a flicker or a jump, and only on the page in view. It rests after about a minute.
5. Set the region of the phone to France, then to Canada, and restart flust: "Où aller en France" shows on the fourth text, then does not.
6. Light theme: the screen is dark, with light icons in the status bar, from the moment it slides in.
7. The smallest phone, then the largest text size, in the four languages: every text can be read to its end, and the button stays in place.
8. TalkBack and VoiceOver: only the page in view is read, without the wave nor the dots. "Suivant" says the new place and the title once, and the focus stays on the button. "Suivant" alone goes through the four texts.
9. Reduce Motion: no wave moves, and "Suivant" changes the page at once.
10. With the app lock on, leave flust on the third text and come back: it asks to unlock, then shows the third text.

### Line drawings

On the slowest phone at hand, in a release build ([0067](../decisions/0067-line-drawings.md)). The screens are drawn on a computer in the tests, so nothing here has been measured before.

1. Urge screen, for two full breaths of each rhythm ([0074](../decisions/0074-more-ways-through-an-urge.md)): the petals open and close, and rest while the breath is held, without a jump when the phase changes, on "Encore" too. The number changes with the words, and the flower starts each phase with them. Nothing flickers. The petals are full, light near the heart and darker at the edge, with rounded tips. No line, band, gap or double edge shows, open, closed or in between. The text in the heart does not move, and stays well away from the petals. The same at the largest text size and in English.
2. The same for 5 minutes, unplugged: note the frames that came late (`adb shell dumpsys gfxinfo <package> reset`, then the same without `reset`), the 90th and 99th percentiles, the battery level before and after, and whether the phone gets warm. Two still images move, so no frame should come late once the screen is open ([0070](../decisions/0070-lines-that-move.md#update-2026-12-30-a-flower-with-full-petals)). Then open the urge screen ten times from home: it slides in without a stop. If it does stop, lower the number of fills in `src/features/emergency/breathing-drawing.ts`.
3. Leave flust during the inhale and come back a few seconds later, then open a note from the screen and close it: the flower starts again where the text is, at the speed it would have had.
4. Remove animations on: the flower stays open and still, and the text goes on.
5. Light theme: the urge screen is dark, with light icons in the status bar and light navigation buttons, from the moment it slides in. The note and the help screen opened from it are light, with dark icons. Back home, the icons are dark.
6. Urge screen, with a plan, on the smallest phone at hand at the default text size, with the three buttons of the system then with gestures: the flower, the whole plan, "M'occuper", "Écrire", "Parler à quelqu'un", "J'ai tenu" and "J'ai eu un écart" show without scrolling.
7. Home, in both themes: the wave reaches both edges of the screen, and its four veils slide over one another without a jump. No part of it flickers or trembles, above all where a veil gets thin: look at it for a minute on a real iPhone. No upright crease or band shows in the colors, and in the light theme the veils are violet, not grey. Nothing is cut above or below, and a clear gap stays between the wave and "sans interruption" above, and the line of a lapse or the rows below, after four quick taps in the same place too. It slows down to rest after 60 seconds. Open another tab or leave flust while it moves, and come back: it leaves again from where it was. With Remove animations on, it never moves and does not answer a tap.
   - Smoothness, first on the slowest phone at hand ([0070](../decisions/0070-lines-that-move.md#update-2026-12-30-veils-of-silk-that-answer-a-tap)): reset `gfxinfo` as above, wait 30 seconds with the wave moving, and note the late frames and the 90th and 99th percentiles. The same while tapping it once a second, when it is drawn twice as often. Then scroll home and change tab while it moves: neither is slower than with Remove animations on. On an iPhone, look at the same with the Core Animation tool of Instruments.
   - Rest: reset `gfxinfo` again 80 seconds after the last tap, with the screen set to stay on, and wait a minute: almost no frame is drawn.
   - Battery: leave home open for 10 minutes and tap the wave each time it rests. Note the battery level before and after, and whether the phone gets warm, then the same with Remove animations on.
   - Tap: the veils part softly where they are tapped, and the opening runs to both sides and fades. Tap several times, in one place and all over: the openings add up, and nothing jumps. Hold a finger on the wave, drag it sideways, then scroll home from it, slowly and with a flick: the wave does nothing, and home scrolls as from anywhere else. On a phone where home scrolls, tap the wave to stop a scroll that still runs: the veils may part, but nothing looks strange. Hold a finger elsewhere on the screen and tap the wave: it does nothing. TalkBack and VoiceOver do not stop on the wave.
8. "J'ai tenu", in both themes: the calm screen fades in dark, without a light flash. The wave reaches both edges of the screen. It arrives high and quick, and settles without a jump into nearly level veils in about 6.5 seconds. "Revenir à l'accueil" works before it has settled, and the back button leads home too. Note the late frames of the first 4 seconds (`gfxinfo`, as above): this is when a wave is drawn the most often.
   - Tap "J'ai tenu" twice quickly, then make a readable export: the visit is there once, as held.
   - Lock and unlock during the movement: the lock covers it, then the wave goes on. With Remove animations on, the level veils show at once.
   - At the largest text size on the smallest phone, the button is in view and the texts are whole. TalkBack and VoiceOver read the two lines and the button, not the wave.
9. Parcours, "Tes 12 rangs": at 60 points, the lines of the emblems are separate and none is cut at the edge. The locked ones read as outlines. On "Parcours" itself, the four rows show whole over the tab bar at the default text size, on an iPhone from 393 by 852 points and an Android phone from 360 by 800 with gestures, and the emblem does not change size as the tab opens.
10. New rank, on the slowest phone at hand, in a release build, with a date 7 days back for "Rivière", then 365 for "Océan", and on a seal: the flower starts once the screen is in place, its petals unfold without a late frame and come to rest without a jump, and the lines are as sharp as those of "Parcours". "Continuer" works during the movement. Measure the late frames (`gfxinfo`, as above) and the memory with the screen open (`adb shell dumpsys meminfo <package>`): the eight images add about 16 MB at three pixels per point.
11. New rank, during the movement: leave flust and come back, lock and unlock, change the theme. The flower is open and does not play again. With Remove animations on, everything shows at once. TalkBack and VoiceOver reach the name and the lines from the start, each once.
12. Welcome screen, at the default text size and at the largest: the loop has separate lines, is not cut, and never covers a text. "Commencer" is in view on the smallest phone at the largest text size. On the welcome screen, the loop turns a little and back without a jump, in one piece with sharp lines, and slows down to rest after 35 seconds. It is still with Remove animations on.
13. Lock screen: leave flust and come back. The symbol and the wave are at the same place on the cover and on the lock screen, and nothing jumps, with a face or a finger enrolled and without. The wave reaches both edges, starts slowly and rests after 60 seconds, touches no text and no button, stays faint, and is still with Remove animations on. On the smallest phone, and at the largest text size, it is lower or gone, and the buttons come first. Leave flust from a screen with a movement, on the slowest phone at hand: the cover is there at once. TalkBack and VoiceOver do not stop on the wave.

## iOS

The [flows on iOS](testing.md#on-ios) cover the onboarding, home, a check-in, the emergency screen, a lapse and its undo, a note, the statistics, the help numbers, a reminder with the system's dialog, the app lock with Face ID, the filter refused, turned on and erased, erasing everything, and the data after a relaunch, on a simulator. A simulator has no passcode, keeps no protection of the files and never sleeps, and the flows open no site. There is no layout check on iOS either. On an iPhone, with a signed build:

1. Face ID: the system asks for permission with the flust text, and unlocking works; the passcode works as a fallback. Then items 5 and 6 of [Lock](#lock), with Face ID covered so that the passcode is asked.
   - Turn the passcode of the iPhone off with the app lock on: the lock shows as paused, and flust opens without asking. Turn it back on: flust asks again.
   - With "Immédiatement", share the error report from About, open Mail or Notes from the sheet, leave flust, then come back: the sheet and what it opened are gone, and flust asks to unlock. After the unlock, the report can be shared again.
   - Do it again, leaving flust the moment the sheet starts to open, several times. No sheet shows over the lock screen, whose button answers at the first tap.
2. Notification previews: hidden on the lock screen when Show Previews is set to When Unlocked.
3. App switcher: the preview is hidden.
4. Opening `flust://emergency` in Safari does nothing. The absence of `CFBundleURLTypes` in the built `Info.plist` is checked in CI ([0035](../decisions/0035-no-url-scheme-in-production.md)).
5. The relock after a sleep with the date moved back, as on Android ([Lock](#lock), items 3 and 4), which also checks that the clock of `modules/flust-privacy` counts sleep on iOS.
6. A reinstall with a stale key, and the keychain before the first unlock: [Testing](testing.md#storage), items 4 and 9.
7. VoiceOver and Dynamic Type at the largest sizes: the checks of [Testing](testing.md#accessibility).
8. Discreet mode: "Carnet" changes the icon to the notebook, with the system's alert, and the name stays flust; the app stays open. "flust" brings the icon back. Erasing everything keeps the notebook ([0060](../decisions/0060-discreet-mode.md)).
9. Erase cut short, with the development build: put the marker in place with some data in flust, by stopping the app from Xcode while an erase runs, or by creating an empty `erase-marker` in the app's `Library/Application Support` through Xcode's container download and upload. At the next launch, the onboarding starts and the marker is gone ([0053](../decisions/0053-video-journal-encryption.md#update-2026-12-15-the-erase-marker-on-ios)).
10. Export: "Tes données" in the settings shows "Exporter tes données". After the warning and the sheet, and the lock when it is on, the system's export dialog offers to save `flust-export-<date>.json`. Saved in On My iPhone, then in iCloud Drive, the screen says it is saved, not that it could not be checked, and the file opens as the JSON of the journey. With the lock off, the dialog shows once the sheet has faded. Cancelled, nothing is saved, and the screen says nothing. Either way, the app's `tmp/flust-save` folder is empty afterwards, as seen through Xcode's container download ([0055](../decisions/0055-readable-export.md#update-2026-12-15-the-export-on-ios)). With the lock off and on, the dialog shows after the confirmation sheet, never "the export could not be saved" with no dialog. Closing the dialog by swiping it down counts as cancelled, and the screen comes back. Then the lock over the dialog, with the app lock on ([0023](../decisions/0023-app-lock.md#update-2026-12-25-the-file-dialogs-of-ios-close-with-the-lock)):
    - With "Immédiatement", leave flust from the save dialog once it has been open for more than 5 seconds, then come back: the dialog is gone and flust asks to unlock. The lock screen answers at once, with no empty sheet nor dimmed background left over it. Note whether the dialog shows for an instant, and whether a tap on its save button then does anything. Unlock at once: the button still says "Export en cours", and at most ten seconds later the screen says "flust n'a pas pu vérifier l'export." and what follows, with no file in the folder. `tmp/flust-save` is then empty. Export again: the dialog opens as before.
    - The same, but after those 5 seconds tap the save button and leave at once, in iCloud Drive with a slow connection: the screen says that the export is saved, or that it could not be checked, never nothing.
    - The same with "1 minute": back after a few seconds, the dialog is still there and works. Back after two minutes, it is gone.
    - The same, leaving while the dialog is still sliding up, then while it is held halfway through a swipe down, and staying away for two minutes: no dialog is left over the lock screen.
    - The same with a folder's provider that shows its own sign in over the dialog: both are gone.
    - With the app lock off, stay away for two minutes: the dialog is still there and works.
    - With VoiceOver, after the dialog has closed, the focus is on the lock screen, nothing of the export screen can be reached, and nothing is said of the export before the unlock. After it, the message is read.
11. Licenses: About, Licences shows one group, Bibliothèques de l'app, with no Listes du filtre: the libraries of the iPhone app with their version and license, such as `react-native`, `expo-sqlite`, Hermes and SQLCipher, and no Android module such as `com.facebook.react:react-android`. A tap on a row shows its text, another hides it, and VoiceOver reads whether it is expanded ([0043](../decisions/0043-third-party-licenses.md#update-2026-12-17-the-iphone)).
12. Backup: "Tes données" shows "Sauvegarde", "Restaurer une sauvegarde" and "Vérifier une sauvegarde". The passphrase rules of [Backup](#backup), step 1, hold. With the app lock on, "Enregistrer la sauvegarde" asks for Face ID or the code first; cancelled, "Aucune sauvegarde n'a été faite." shows and no dialog opens. Then the system's export dialog offers to save `flust-<date>.flustbackup`. Closed by a swipe, the screen comes back with its fields and nothing is saved. Saved in On My iPhone, then in iCloud Drive, "Sauvegarde enregistrée" names the file, never "flust n'a pas pu vérifier ta sauvegarde. Un nouveau fichier est peut-être dans le dossier choisi, mais il risque de ne pas s'ouvrir. Réessaie, ou choisis un autre dossier.". With the app lock on and "Immédiatement", leave flust from the dialog after 5 seconds and come back: the dialog is gone, and once unlocked, the message above does show. Then tap "Enregistrer la sauvegarde", leave during the encryption and come back at once: no dialog shows over the lock screen. The app's `tmp/flust-save` folder is empty afterwards, as in step 10 ([0054](../decisions/0054-encrypted-backup.md#update-2026-12-18-the-backup-on-ios)).
13. Time of the derivation: with little data, the time from the tap on "Enregistrer la sauvegarde", lock off, to the dialog is mostly one derivation. Measure it three times, and three times the restore of that file, from the tap on "Restaurer" to home. Write down the iPhone, its iOS version and the times in 0054.
14. Restore from the settings: the red card shows, the "open" dialog lists every file, and closing it brings the screen back. Left for more than 5 seconds with the app lock on and "Immédiatement", then come back to, it is gone, and the screen comes back after the unlock, its button usable at most ten seconds later. A text file reads "Ce fichier n'est pas une sauvegarde flust". A wrong passphrase reads "La phrase de passe ne correspond pas, ou le fichier est abîmé", and nothing changed. With the right one, after "Remplacer tes données ?", home shows the backup's streak and language. Then Tout effacer: the welcome screen offers "Restaurer une sauvegarde", which restores with no sheet. Before the restore, "Vérifier une sauvegarde" with the same file reads "Sauvegarde vérifiée" and the day it was made, and changes nothing.
15. Between platforms: a backup made on the Android phone ([Backup](#backup)), copied to the iPhone through iCloud Drive or a computer, opens on the iPhone with its passphrase, passphrase typed with accents included, and shows the same data. A backup made on the iPhone, copied to the Android phone with `adb push`, opens there the same way.
16. VoiceOver on: on the backup screen, a confirmation that differs is announced; on the restore screen and the one that checks a backup, a wrong passphrase is announced, and so is "Sauvegarde vérifiée".
17. Passphrase fields, with a keyboard of another app installed and chosen, such as SwiftKey or Gboard: on the backup and restore screens, the fields show the Apple keyboard, also after "Afficher la phrase". Once shown, each passphrase appears under its field, and a long press on it selects nothing and offers no copy. With the cursor in the confirmation, on a small iPhone, "Afficher la phrase" pushes that field down: it stays in view over the keyboard.
18. Filter on an iPhone, in this order, with a build that Apple has granted Family Controls ([0057](../decisions/0057-ios-content-filter.md#update-2026-12-22-the-screens)). Write down the iPhone, its iOS version and what differs in 0057:
    - New install: no Screen Time dialog shows at launch. The onboarding step says that private browsing is disabled in Safari, above "Activer". "Plus tard" goes on, and the settings show "Désactivé".
    - Turn the app lock on with "Immédiatement" for the next two points. Note whether flust asks to unlock after Apple's dialogs, and whether the filter is on in the end. The onboarding step comes with the lock off, since a new install and an erase both turn it off: judge the unlock from the filter screen only.
    - From the filter screen, turn the switch on: the sheet says it again. "Plus tard" changes nothing. "Activer" closes the sheet, then the system's dialog shows, never before the sheet is gone and never not at all. Note how long it takes. After a second without an answer, "flust a demandé l'accès à Temps d'écran et attend la réponse." shows under the switch, which does not move, and goes with the answer. With VoiceOver, on a request with no access given yet, note whether that sentence gets in the way of the dialog. Do the same from the onboarding step, which shows only once: before each try, remove the access in Settings unless the try says otherwise, then erase everything. Do it with the largest text too: the sentence is in view, both buttons stay on the screen, and "Plus tard" and the back button can be used while it shows, but not "Activer". If the dialog is slow enough, tap "Plus tard", then accept the dialog on the next step: flust stays there, and the settings say "Désactivé" once the onboarding is finished. Then do the same with the back button instead: the sentence is there when you return to the step, and accepting turns the filter on. Then erase with the access still given and tap "Activer" on the step: if the sentence shows, tap "Plus tard", and the filter stays off with no dialog. Last, tap "Activer", then "Plus tard" before the dialog shows, and turn on the lock on the next step, which asks for Face ID: note what shows if both dialogs meet. On a small iPhone with the largest text, do it from the filter screen too, with the switch and with "Vérifier l'accès": note whether the sentence is below what shows. If the dialog is slow enough, go back and open the filter screen again before answering: the sentence is there and the switch cannot be used.
    - Close that dialog without accepting: no message shows and the filter is off. Accept it: "Le filtre est activé.", the switch is on, and VoiceOver reads the line. If "flust n'a pas pu activer le filtre" shows, the store does not read back: note it first.
    - In Safari, private browsing is gone, a well-known adult site is blocked, and so is one of the 45 names.
    - Close flust from the app switcher and open it again, 5 times, then once after a restart of the iPhone. Apple does not document what the status reads then. Note whether the settings say "Activé" or "À vérifier", after how long, and whether "Filtre à vérifier" shows on home, even for a moment. If it says "À vérifier", wait 30 seconds, leave flust and come back, and note when it changes. "Filtre inactif" must not show. If "flust ne sait pas si le filtre est actif." shows and stays after several "Réessayer", a call to Apple may never have answered: it blocks the next ones until flust restarts. Note it, close flust and open it again.
    - Still with "À vérifier", tap "Vérifier l'accès": the sheet shows, then "Le filtre est activé.". Note whether the system asks anything: Apple says that it does not.
    - In Settings, Screen Time, find the apps that have access to it and note the exact path and names, in French and in English, and whether flust's own page in Settings has a second switch. Turn flust off with flust still open, then come back. Apple does not document what flust reads then. Note what the filter screen says after about 4 seconds, and again after closing and opening flust: "Le filtre ne protège pas." with "flust n'a plus accès à Temps d'écran.", "flust n'arrive pas à vérifier que le filtre protège.", or "Le filtre est activé.", which would be wrong. No dialog shows by itself. Note whether the site is still blocked and whether private browsing is back.
    - With the access still removed, ask to turn the filter off, wait and confirm. Note which one shows, then again after closing and opening flust: "Le filtre est désactivé.", alone or with "Il peut revenir si tu redonnes à flust l'accès à Temps d'écran.", or "flust n'arrive pas à vérifier que le filtre est désactivé.". It must never read as on or "Filtre à vérifier" on home, however many times flust is opened. If it says that it cannot confirm it, tap "Vérifier l'accès" and refuse, then again and accept: the filter must never turn on, and it ends on "Le filtre est désactivé.". Otherwise, give the access back in Settings and open flust: note whether the filter is there again, and whether the site is blocked. If it is, turning it off takes the 20 minutes. Then turn it on again and remove the access for the next point.
    - With the access given, close flust and open it, and turn the filter off after the wait while the settings still say "À vérifier", if they do. Note what shows, then what "Vérifier l'accès" does. If the status settles as approved only after the turning off was confirmed, and the store still holds the filter, the filter is on again and takes the 20 minutes again: note whether it happens. If the status stays not determined at every launch, every ordinary turning off ends on "flust n'arrive pas à vérifier que le filtre est désactivé." until the access is checked: note it in 0057, since that would need another design. If flust says that the filter is off after another launch while the site is still blocked, the store can be neither read nor cleared before the access is confirmed: write it down in 0057.
    - Turn the filter off. Remove the access in Settings with flust still open, come back and turn the filter on at once. Apple does not document whether the status still reads as approved then, nor whether the store takes the filter. Note whether a dialog shows, what flust says, and whether the site is blocked.
    - "Réactiver le filtre" shows the sheet, then turns the filter on.
    - Without a passcode, then signed out of the Apple Account, then in airplane mode, on an iPhone that has not given the access yet: each message says what to do, and none shows a code. Then, in airplane mode, turn on VoiceOver, tap "Activer" and leave the screen at once. Wait 30 seconds and open it again: "L'iPhone doit être connecté à Internet. Vérifie la connexion, puis réessaie." shows, and VoiceOver reads it once, in full, about a second after the screen opens. Leave after that and come back: it is gone. If the answer always comes before the screen can be left, note that this could not be checked.
    - Restore a backup with the filter on: it reads as it did before the restore, and turning it off asks for the 20 minutes.
    - Tout effacer with the filter on: the screen and the sheet say that the filter, if it is on, is turned off too. It ends on the welcome screen, and private browsing is back in Safari. Then with the access removed in Settings first: it ends on the welcome screen, or on "Tes données ont été effacées" with "Continuer", never on "L'effacement n'est pas fini". Note which one, and whether the site is still blocked after each. Then once more right after opening flust, while the settings still say nothing next to "Filtre". If the welcome screen shows while the site is still blocked, flust could not see that the filter was left: write it down in 0057, since the screen of that case waits for it.
    - Tout effacer during a request. With the filter on, remove the access in Settings, come back, tap "Réactiver le filtre", then "Activer". If the system's dialog is slow enough, go back and erase everything before it shows. Note whether it ends on the welcome screen or on "Tes données ont été effacées" with "Continuer", and whether the site is still blocked. Then accept the dialog: the new journey must not turn the filter on. If the filter reads as on or the site is blocked then, the store was not cleared during the request: write it down in 0057. If the dialog always shows too soon, note that this could not be checked.
    - Other browsers and apps that show pages: note which ones the filter covers.
    - At the largest text size, the filter screen, the sheet, the onboarding step and the erase screens scroll, with every button within reach.
19. Filter delay ([0040](../decisions/0040-filter-delay.md#update-2026-12-22-the-wait-on-ios-without-the-date)). Close flust from the app switcher before each change, and turn automatic time back on after:
    - Ask to turn the filter off, wait 2 minutes with the phone asleep, and open flust: about 18 minutes are left.
    - Move the date 5 minutes forward: the wait left has not moved. Move it back a day: it has not moved either.
    - Move the date forward a day, on a phone up for more than 30 minutes: the request is gone and the filter is on.
    - Ask again, keep the filter screen open and the phone awake for 2 minutes, restart the iPhone, wait 5 minutes and open flust: the wait left is about 18 minutes minus the time since boot, never less. This also checks that the clock of `modules/flust-privacy` starts again at boot.
    - On an iPhone restarted less than 5 minutes ago, ask again, restart it, and open flust 10 minutes later: the wait left is more than 10 minutes and less than 20, and no confirmation shows.
    - Keep the filter screen open until "Confirmer" shows and for at least 10 seconds more, so that this state is saved, restart the iPhone, and open flust more than 10 minutes later: the request is gone and the filter is on.
20. Action of the icon ([0073](../decisions/0073-urge-from-the-icon.md)), as on Android ([Action of the icon](#action-of-the-icon)), items 1 to 5 and 8, which nothing but an iPhone can show:
    - A long press on the icon offers "Respirer" above the system's own actions, with the "wind" symbol, and nothing of the kind before the onboarding ends or after an erase.
    - It opens the urge screen with flust closed from the app switcher, then in the background, and behind the lock with Face ID.
    - With the notebook icon: the same action, once.
    - With the export dialog open: the urge screen is under it once it is closed.
21. Trusted person ([0075](../decisions/0075-trusted-person.md)): steps 1 to 5 and 8 to 10 of [Trusted person](#trusted-person). "Écrire à" opens Messages with the number and the whole text, accents included. Apple does not document the text of the link, so look at it on each large version of iOS. "Ou appeler" shows the system's question before the call. On an iPad or an iPod without calls, the line gives the number.
22. Blocked apps on an iPhone, with a build that has Family Controls ([0071](../decisions/0071-block-apps-on-iphone.md)). Apple's pages leave most of this open: write down the iPhone, its iOS version and what differs in 0071.
    - "Apps bloquées" is under "Filtre" in the settings, with "Aucune". Tap "Choisir quoi bloquer": Apple's dialog for the access shows if flust does not have it, then the picker, with "Annuler" and "Terminé" in the language of flust. It cannot be swiped away. If the picker never shows, or shows empty, note it first.
    - Open a large category in the picker, search for an app, and add a web site: note whether the picker stops or goes blank. "Annuler" changes nothing.
    - Choose one app, one category and one site, then "Terminé": the numbers are right, and each is blocked at once. If "flust n'a pas pu appliquer ton choix. Réessaie." shows, the store does not read back: note it. Note what Apple shows over a blocked app, whether a site of the category is blocked in Safari, and whether Instagram opens in Safari with only its app chosen.
    - Tap "Modifier ton choix": the picker shows the same things as chosen. "Terminé" with nothing changed starts no request. If one starts, the picker exchanges its values: write it down in 0071. Do it again after closing flust and after a restart of the iPhone.
    - Choose an app, then its category too: note whether the picker drops the app, and whether a request starts.
    - Take one app out and add another in one go: the new one is blocked at once, and the other stays blocked for 20 minutes, then until "Débloquer". Open the picker during the wait: the app taken out is not chosen in it. Take out one more: the wait is 20 minutes again.
    - Tap "Tout débloquer", wait 18 minutes, tap a reminder, open "Apps bloquées" again and add an app: the wait is 20 minutes. Go back to the first screen 2 minutes later: it shows 18 minutes and no "Confirmer".
    - In airplane mode, with the access given, change the choice: the picker opens and the change applies. Note whether the picker shows web sites then.
    - With 50 apps blocked, exchange one for another: the message says that nothing was added, and the one taken out waits. After "Débloquer", the exchange goes through.
    - Choose more than 50 apps: the message shows and nothing changes. Then choose 50 apps, and 50 sites with the filter on: note whether all are blocked, and whether the filter still blocks an adult site and one of its 45 names.
    - With the filter on, unblock everything after the wait: the filter still works. Block again and turn the filter off: the apps are still blocked.
    - Turn flust's access off in Settings: note whether the apps open again, at once or later. Back in flust, the screen says that blocking does not work. Give the access back: note whether the apps are blocked again. The screen asks to choose again, never "Le blocage est activé.". Choose exactly the same things again: note whether they are blocked, since Apple may give back the same values. Then do it once more with one app only: until what was there before is unblocked, the screen says "Une partie du blocage ne marche peut-être plus.", also after a restore. Remove the access once more, come back and tap "Modifier ton choix" at once: note whether Apple's dialog shows, and whether what is chosen is blocked. Do the same with flust closed the whole time, and note what the screen says and whether the apps are blocked.
    - Restart the iPhone and do not open flust: the apps are still blocked.
    - With the app lock on and "Immédiatement", leave flust from the picker once it has been open for more than 5 seconds, then come back: the picker is gone, flust asks to unlock, and nothing has changed. The same while the picker is sliding up.
    - Restore a backup made before: the apps are still blocked, and a request that was waiting is gone.
    - Tout effacer with apps blocked and the filter on: both are gone. Then block an app and remove flust from the iPhone: note whether the app opens.
    - VoiceOver reads the state, the numbers and the wait. At the largest text size, the screen scrolls with every button within reach.
    - Leave a choice in place for several weeks, on iOS 26.5 or later if possible: note whether it still blocks, since Apple says that its values can expire. Then take one app out: if the screen says that flust no longer finds this choice, the values changed. "Tout débloquer" must then work. Write it down in 0071.
23. [Prendre un moment](#prendre-un-moment), items 1 to 9, on an iPhone with a notch or an island and on the smallest one: the petals have clean edges, and "Terminer" stays above the home indicator.
24. [À lire](#à-lire), items 1 to 10, on an iPhone with a notch or an island and on the smallest one: the swipe between the pages does not close the screen, and the button stays above the home indicator.
25. Apps kept from being deleted, on an iPhone with a build that has Family Controls ([0077](../decisions/0077-keep-apps-on-iphone.md)). Nobody has tried it yet, and developers report a setting that stays after it is turned off: use an iPhone that you can reset, and back it up first. Write down the iPhone, its iOS version and what differs in 0077.
    - The switch "Empêcher de supprimer des apps" is under "Filtre" on the filter screen, and off. With no access given yet, turning it on shows Apple's dialog, then the switch is on and the filter stays off.
    - On the home screen and in the App Library, try to delete another app, then flust: note whether "Supprimer l'app" shows and what it does. The same in Settings, General, iPhone Storage. It must work with the access that flust asks for, which is the individual one.
    - Offload an app from iPhone Storage, update one from the App Store, and install one: note what still works.
    - Restart the iPhone without opening flust: apps still cannot be deleted.
    - Turn it off: the countdown and "Annuler la demande" show under the switch. After 20 minutes, "Confirmer" comes under it, and the first button does not move. Until "Désactiver", no app can be deleted. Right after it, delete an app. If it cannot be deleted while the switch is off, note it first: try again after a minute, then after a restart, then after turning the setting on and off again, then after removing the access in Settings, and write down what worked.
    - With the filter on, turn off this setting, then the filter 5 minutes later: two countdowns show, each with its own buttons. Confirm this one: an adult site is still blocked. Turn the filter off with this setting on: apps still cannot be deleted.
    - With the setting on, erase everything: an app can be deleted at once.
    - With the setting on, remove flust's access in Settings: note whether an app can be deleted, at once or later. Back in flust, the screen says "Ce réglage ne marche peut-être plus.". Turn it off there and wait: note whether it reads as off, or whether flust asks for the access to finish. If it does, give the access with the switch of the filter instead: this setting goes off by itself, and does not come back on when flust is closed and opened.
    - Turn it on, remove the access in Settings, then delete flust: note whether other apps can be deleted. Install flust again and note what the switch shows. Do it again by deleting flust in any other way that iOS still offers with the access given.
    - Restore a backup made while it was on, on the same iPhone: it is still on, and a request that was waiting is gone. On another iPhone, it is off.
    - VoiceOver reads the switch with its line, what was asked and the time, then "Empêcher de supprimer des apps" as the hint of the two buttons. At the largest text size, everything in the row is whole.
