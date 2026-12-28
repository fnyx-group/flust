# 0047 Foreground service and restart jobs of the Android filter

## Context

On a Xiaomi Poco F4 (HyperOS, Android 14), swiping flust away from recents killed its process (`ProcessSceneCleaner: SwipeUpClean`), and the VPN disconnected 80 ms later. Nothing restarted it, not even with always-on VPN, autostart allowed and no battery restriction. On stock Android the filter survived a swipe. Huawei, Honor, OnePlus, Oppo, Realme, Vivo and Samsung are known to kill background work in similar ways.

The VPN service then ran as a plain started service in the app's process, and nothing ran after a kill except flust's own resume when the person opened it again.

Two experiments ran on that phone, with field APKs and a log that only lasted for the test:

1. The VPN service in a process of its own (`android:process=":filter"`). HyperOS killed both processes on a swipe, 2 ms apart, the filter's at `adj 200`. The split also moved the status the app reads into another process. It was reverted.
2. The VPN service in the foreground, with restart jobs. No kill at all: `onTaskRemoved` ran, the one-off job ran three seconds later and found the filter running, and the process kept its pid. Swiping and closing all recents kept the filter blocking. The notification permission was not granted, so no notification showed, and the foreground service still protected the filter.

On the API 37 emulator, `am crash` ended flust's process and Android did not restart the service. A forced run of the periodic job started a new process, which started the service in the foreground from the background, and the filter blocked again within two seconds, with the notification's words in the language chosen in flust.

## Decision

- `FilterVpnService` runs in the foreground, in the app's process, with the `systemExempted` type from Android 14. Android reserves that type for a few kinds of apps, VPN apps among them ([Foreground service types](https://developer.android.com/develop/background-work/services/fgs/service-types)). The manifest declares it, with `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_SYSTEM_EXEMPTED`. The release check fails on a build whose filter service lacks the permissions or has another type than `systemExempted`, or that lacks the restart job bound with `BIND_JOB_SERVICE`.
- Every start goes through `startForegroundService`, and the service calls `startForeground` as soon as it has read its settings, for every start but a stop. On Android 8 to 11 a foreground start is allowed from the background. From Android 12, Android's documented exemptions do not cover jobs, but its code exempts an app that holds the VPN consent (`REASON_OP_ACTIVATE_VPN` in `ActiveServices`). A start that is still refused is caught and logged in the development build.
- A refused foreground stops the service, with its tunnel closed and the `failed` stop reason, when the start came from `startForegroundService`: Android does not let such a start go unanswered, and ends the app when the service stops without answering it too, but the tunnel is then closed and the reason recorded first. The filter stays on in the settings and the restart jobs stay, so they try again. The sticky restart and the always-on setting start the service with `startService`: refused the foreground, the filter runs in the background, as before this change (`StartDecision`).
- The notification:
  - One channel, "Service en arrière-plan" or "Background service", of low importance, silent, without vibration or badge, hidden on the lock screen (`VISIBILITY_SECRET`). The text, "Actif en arrière-plan" or "Running in the background", does not say what flust is for. A tap opens flust.
  - flust never asks for the notification permission for it. Without the permission, with the channel turned off, or with the notification swiped away on Android 14 and later, the service stays in the foreground and keeps filtering.
  - The words come from the app's translations, in the language chosen in flust, as for the reminders. The app passes them with each start and through `describe` at launch and at each change of language. The filter keeps them with its settings, encrypted, so that a start without the app, at boot, by always-on or by a job, uses them too. A built-in English text is used only when no words were ever stored. New words alone never set up a new tunnel (`FilterConfig.filtering`).
- The settings are read, changed and written under one lock per process (`FilterSettingsFile`), since the module, the service and the jobs write them from different threads. A read that fails, such as a passing Keystore error, gives the defaults with the filter off to act on, and is never saved: every writer skips its write, the app reports a failed start or stop, and the service keeps a running tunnel with the settings it has, or stops with the `failed` reason and keeps the restart jobs. The [update below](#update-2026-12-25-settings-that-cannot-be-read) says what the app shows then, and what always-on starts with.
- `FilterRestartJob`, a JobService, is the safety net behind the foreground service:
  - A one-off job, three seconds after flust leaves recents (`onTaskRemoved` of the service, and the end of the activity), at the latest 15 seconds after.
  - A periodic job every 15 minutes, kept across reboots, scheduled once the tunnel runs and cancelled only when the filter is turned off.
  - Each run starts the filter only when it was left on, the VPN consent still holds and no tunnel runs (`RestartDecision`).
- The development build logs the restart events with the filter's other events (`FlustFilter`): a job scheduled, a decision, a start accepted or refused, the tunnel running again, a foreground start refused. Only fixed words and exception classes, as for the stop reasons. The production build logs nothing.
- The process split stays rejected, and no guidance per manufacturer is shown for now. It is added if a full day with the screen off, on the Poco F4 or another brand, shows a kill.

## Consequences

- Google Play asks for a declaration of the foreground service types in the Play Console, besides the VpnService one: what the service does, the impact on the person if Android defers or interrupts it, and a video ([Google Play VpnService declaration](../release/google-play-vpn-declaration.md#foreground-service-declaration)).
- A person who allows notifications sees a silent one while the filter runs. They can turn its channel off in Android's settings without losing the protection.
- Jobs survive a kill, not a force stop, which also cancels them. After a force stop, the filter comes back when flust opens, or with always-on VPN.
- The periodic job wakes flust every 15 minutes at most, less often in Doze and in the rarer standby buckets. A run that finds the filter running does nothing else.
- Settings written before this change have no notification words: the English text shows until flust opens once.

## Update, 2026-12-25: settings that cannot be read

The writers already skipped their write after a failed read, but the readers took the defaults for the person's choice. With no tunnel running, the app said that the filter was off, and the filter screen deleted a pending request to turn it off. The start at boot, the restart jobs and the resume at launch skipped a filter that was left on. A start by always-on ran with moderate YouTube, even when Strict YouTube had been chosen. A file that could not be examined counted as no file, as on a new install, and the next write could replace it. A write that failed also dropped the settings from memory, so the next read could fail while the tunnel ran.

A read now has three outcomes (`ConfigRead`):

- It works, or there is no file, which only the listing of its folder can tell: the filter is on or off as it says.
- It fails, on a Keystore or a storage error. Most of these pass. Some never do, such as a key that the phone keeps but refuses to use, and flust cannot tell which. The file stays as it is, since it may be read again.
- The settings are lost: AES-GCM refuses the file, or it is too short to hold anything. The file is damaged, or its key is gone. It will never open again.

What changes:

- The status gives null for the filter and for Strict YouTube when it cannot read them. A running tunnel is a fact: the settings it filters with are given instead, and the filter reads as on while it runs, even when the stored settings say off, unless it was just turned off. Once the file can be read again, Strict YouTube is given as stored, so it can show off for up to a minute while the tunnel still filters with it, until the service reads the settings too. Without a tunnel, flust says that the filter is not protecting and that it cannot read the settings. A request is dropped only when flust reads that what it is about is off.
- The start at boot, the resume at launch, the swipe from recents, the end of the activity and a start of the service that finds no readable settings ask for the one-off job. The job skips a filter whose settings still cannot be read, and the periodic job stays.
- The person can turn the filter on all the same, and always-on starts it too (`RequestedStart`). It runs with Strict YouTube, and settings that may be read again are not touched. The service reads them again every minute. Once it can, it saves that the filter is on and sets up a tunnel with the stored YouTube level. A filter turned off meanwhile stays off.
- Lost settings are replaced, but only by what the person does in flust: turning the filter on, which also turns Strict YouTube on, or confirming a request after its wait. The words of the notification and always-on never replace them.
- When the app does not know the YouTube level, a start leaves it to the module, which keeps the one stored. Before, a start asked for just after a failed read could turn Strict YouTube off with no wait.
- A write that fails keeps the settings in memory, since the file has not changed.

When the settings never become readable and are not lost:

- Turning the filter on that way waits for the tunnel, three seconds, or up to 15 while the service is still starting it, and says that the filter could not start when it does not run.
- Nothing is saved, so a filter turned on this way ends when flust is killed or the phone restarts, unless always-on starts it again. flust then shows that it is not protecting, and the person turns it on again.
- Turning it off takes the 20 minutes and the confirmation, then stops the tunnel. flust goes back to saying that it cannot read the settings. It remembers the off in memory: nothing brings the filter back except the person or always-on, and the off is saved at the first read that works. That memory ends with flust's process: after a kill, a crash or a reboot, and after a swipe from recents, since Android ends an app that has no tunnel left. If the settings can be read after that and still say on, the filter comes back: at the reboot, when flust opens, or a few seconds after it is left if the phone kills it then. Turning it off takes the wait again.
- Strict YouTube cannot be turned off alone, since no level can be kept: flust says that it could not be.
- Clearing flust's data in Android's settings removes the file, with everything else flust holds.

The file, its format, its key and what it holds do not change. Someone who had turned the filter off also sees it as not protecting while the settings cannot be read: flust cannot tell the two apart, and it is true for both.

One case was left as it was, a Keystore error that reads as a missing key. The next update closes it.

## Update, 2026-12-25: a Keystore error never replaces the key of the settings

One key of the Android Keystore encrypts the filter's settings, and nothing else. flust looked it up with `getEntry`, which gives nothing for a missing key, but also for most errors: for any of them from Android 12, and for a Keystore service that cannot be reached on Android 7 to 11. flust then made a new key under the same alias, even to read. The new key replaced the good one, and the settings were lost for good. This was found by reading Android's sources, not seen on a phone. The keys that expo-secure-store keeps have the same defect, which is handled apart.

What changes (`KeystoreSeal`):

- The key is looked up with `getKey`. From Android 12, it gives nothing only when the Keystore answers that there is no such key, and throws for any error.
- On Android 7 to 11, `getKey` also gives nothing when the service cannot be reached. flust then asks it to delete an alias that no key ever has, `flust-filter-config-no-key`. That deletes nothing, and throws if the service does not answer. If it answers, the key is looked up once more. Each lookup opens a new connection, since one that was open when the service restarted stays dead.
- A read never makes a key. When the Keystore answers that there is none, the settings are lost, as above. After any other failure, they cannot be read, and may be later.
- A write makes a key when the Keystore answers that there is none. After any other failure, the key stays for as long as there is a settings file, and nothing is saved: the app says that the filter could not start, or an unsaved start runs and tries again.
- flust replaces the key in one other case only, when there is no settings file ([next update](#update-2026-12-25-a-broken-key-is-replaced-when-there-is-no-settings-file)).
- A key can stop working while flust runs, with the settings still in memory. Turning the filter off failed then each time, after the wait and the confirmation, until flust's process ended. A tunnel that runs is now stopped all the same. As with settings that cannot be read, the off is remembered in memory and saved at the first write that works. flust says that the filter is off, which is true, but the file still says on: once the process has ended, the filter can come back if the settings can be read again. The wait and the confirmation do not change.

The algorithm, the key's parameters, its alias and the format of the file do not change: the settings already on phones stay readable.

What remains:

- From Android 12, a key that is there, but that the phone can never read again, is no longer replaced while there is a settings file. It never was on Android 7 to 11, nor on any version when the phone reads the key and refuses to use it. The settings then stay unreadable, with what the previous update says of errors that never pass. flust cannot tell this case from an error that passes. Clearing flust's data in Android's settings removes the key too.
- If it breaks while flust runs, a filter turned off cannot be turned on again in flust until its process ends. The settings then cannot be read, and the filter can be turned on without being saved.
- On Android 7 to 11, a service that answers, but wrongly says that it holds no key, is believed.

## Update, 2026-12-25: a broken key is replaced when there is no settings file

A key broken before anything was saved failed every write, so the filter could never be turned on in flust. No file depends on such a key.

- When a write fails with a Keystore or cipher error, whether the key cannot be looked up or is refused on use, flust looks for the settings file. If there is none, it makes a new key under the same alias, which replaces the broken one, and tries the write once more. If that fails too, the error goes up as before: the app says that the filter could not start, and always-on still starts it, unsaved.
- There is no file only when both its folder and the file itself say so. A folder that cannot be listed says nothing, and the key stays.
- A file that is there always keeps its key here, even when its settings are lost or cannot be read.
- All of this happens under the lock that every read and write of the settings holds, so no file can be written in between.
- The error may be a passing one, and the key a good one. Replacing it then loses nothing, since nothing is sealed under it.

A read still never makes a key. The key's parameters, its alias and the format of the file do not change.

## Update, 2026-12-28: another VPN is left alone

flust called `VpnService.prepare()` to know whether its VPN consent holds: each time the app read the filter's status, every two seconds on the filter screen, at each launch, at each run of the periodic job and at boot. That call does more than read. In Android's `Vpn.java`, read in the tags of Android 10 to 17, when the app that asks still has the consent but another app has the VPN, `prepare` calls `prepareInternal`, which disconnects the other VPN and hands the place over, without a dialog. The consent of an app stays when another VPN is connected, so opening flust, or waiting for its job, cut the VPN that the person had just chosen. This was found by reading the code. No phone has shown it yet: the [manual checklist](../development/manual-checklist.md) has the test.

Two other facts, read in the same files:

- `establish()` does not take the place: it gives nothing to an app that does not have it.
- Android forgets which app has the place at each reboot, unless always-on names one, and when the VPN is disconnected in its settings. The filter then needs `prepare()` to start again.

What changes:

- The consent is read from the app operation where Android keeps it, `android:activate_vpn`, with `AppOpsManager.checkOpNoThrow`. `prepare` and `establish` check the same one. The SDK has no public constant for its name, which is the same from Android 7 to 17.
- Without a tap, flust takes the place only to bring back a filter that the person left on, when the consent holds and no other VPN is up, read just before (`VpnPlace`, `RestartDecision`). That covers a launch, an update, the jobs and the boot.
- Another VPN is up when the network that flust's own connections take, `ConnectivityManager.getActiveNetwork`, is a VPN. The list of all networks also has those of the other profiles of the phone: a VPN in a work profile kept the filter off, and flust said that another VPN had taken over. Android gives the active network of the app that asks, read in `ConnectivityService.java` of Android 10 and 17.
- After a reboot, a filter that ran until the phone went down starts at once. When another VPN had the place, or the person had disconnected flust's, a job starts it 30 seconds later, and 42 at most unless Android holds jobs back. Android does not tell every app of the end of the boot at the same moment, and a VPN then needs a few seconds to connect: one that connects within that time keeps its place. The phone is not filtered meanwhile, except with always-on, where Android starts the filter itself, or when flust is opened. If the other VPN is still there, the periodic job looks again.
- When the settings cannot be read after a reboot, they are read again a few seconds later, once, then by the periodic job.
- A tap that turns the filter on takes the place, from another VPN too. Without a dialog when the consent holds. A tap on Strict YouTube does not: the choice is saved, and the other VPN stays.
- From Android 11, flust knows its own VPN among the networks, so that one that Android still shows just after a crash does not pass for another.

A disconnect in Android's VPN settings is handled as before: the next launch, the periodic job or the one-off job after a swipe from recents brings the filter back, when no other VPN is up. "VPN turned off" now reads "dans Android ou par un autre VPN", since Android tells flust of both in the same way, and the other VPN may be gone when the person looks.

What remains:

- A VPN has no network until it is connected. If one is connecting, or reconnecting after a change of network, in the very instant when flust brings its filter back, flust does not see it and takes its place. Nothing in Android closes that.
- After a reboot, a VPN set to start with the phone can meet a filter that starts at once, when the filter had the place before. If the VPN asks for the place last, it gets it, and flust gives way. If flust asks last, while the VPN is still connecting, that attempt fails, and the VPN stays off until it tries again or is turned on by hand.
- A VPN that leaves flust out, as some let people choose app by app, is not the network of flust's connections. flust does not see it, and takes its place.
