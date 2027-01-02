# Features

This document lists flust features by version. Each version builds on the previous one. All features work offline, except the Android filter, which forwards allowed DNS lookups. Every feature stores its data encrypted on the device.

## V0.1

### Onboarding

The onboarding runs once, on first launch. Its steps are:

1. Language: French, English, Spanish or German.
2. Reasons: why the user wants to quit.
3. Risk moments: the times and situations where urges are most likely.
4. First if/then plan: "If this happens, then I will do that."
5. Start point: now, or a date in the past, then the protection: the app lock and the evening check-in reminder, both off until turned on. Turning the lock on asks the device once; turning the reminder on asks for notifications. Both can be changed later in the settings.

### Home

The home screen shows:

- whether the content filter protects, when flust knows it,
- the date and the current streak, which opens the "Parcours" tab, over a moving wave that parts where it is tapped,
- the current rank and the total of clean days out of those of the next rank, or the time left to the first one, which also opens that tab,
- on the day of a lapse, one line between the wave and the rank, with the button that undoes it,
- the check-in,
- the emergency button that opens the emergency screen, always on screen, then the lapse link.

The week strip of the last 7 days is on the "Parcours" tab.

During the first 24 hours of a streak, the counter shows hours and minutes. After that, it shows days.

### Ranks

Ranks reward total clean days. The "Parcours" tab shows the current rank, what is left to the next one and the last 7 days, and leads to the statistics, to [a moment to take](#prendre-un-moment) and to [short texts](#à-lire). A collection shows the twelve ranks, and a rank unlock screen appears when a new rank is reached. See [Ranks](ranks.md).

### Emergency screen

The emergency screen helps the user get through an urge. It contains:

- a 20 minute countdown, the time that the user gives themselves before deciding anything,
- guided breathing, with the phone's screen kept on until the end of the countdown, in one of three rhythms, chosen on the screen and remembered ([0074](../decisions/0074-more-ways-through-an-urge.md)):
  - "Longue expiration", the default: 3 seconds in, 1 second more, 6 seconds out,
  - "Régulière": 5 seconds in, 5 seconds out,
  - "Carrée": 4 seconds in, 4 held, 4 out, 4 held,
- three exercises for someone who would rather do something else, opened by "M'occuper", while the countdown goes on:
  - "Relie l'onde", a small puzzle to turn until one wave goes through it, in three sizes, without a score or a time,
  - "Surfer l'envie", a number from 0 to 10, a wave to follow with the finger, then a number again,
  - "Reviens ici", a moment with the five senses,
- the user's if/then plans and reasons, with a button to hide them from someone who could read the screen. They show by default, and the choice is remembered on the phone. Someone who has added a [trusted person](#trusted-person) has a button to write to them between the two, hidden with the rest,
- two exits: "I held on" and "I had a lapse". The first one opens a calm screen, "You held on. Take your time.", with a wave that settles and a button to go home. It never says that the urge is over, which flust does not know.

The 20 minutes are a choice of flust, not the length of an urge. The screen says "It often eases within a few minutes. Sometimes it takes longer." and gives no other number:

- For tobacco, the [NHS](https://www.nhs.uk/better-health/quit-smoking/staying-smoke-free/understand-your-smoking-triggers-and-cravings/) says that cravings usually last a few minutes only. For alcohol and other drugs, [Queensland Health](https://www.adis.health.qld.gov.au/sites/default/files/resource/file/Cravings_Fact_Sheet_v1_lc.pdf) says a matter of minutes, and advises putting the decision off for 5 minutes, half an hour or longer.
- For alcohol, the [treatment manual of Project MATCH](https://webarchive.library.unt.edu/web/20170213230800/https://pubs.niaaa.nih.gov/publications/ProjectMatch/match03.pdf) says a few minutes, and at most a few hours.
- None of these passages cites a measurement, and no study that measures it for pornography was found.

Each visit is recorded with its start, end and outcome. The [statistics](#statistics) count the urges held. Nothing is recorded of the exercises, not even the two numbers. Three buttons above the exits offer the exercises, to write a note now, over the screen, and to talk to someone, for dark thoughts rather than urges, which opens the help resources over the screen. On a common phone at the default text size, the breathing, the plan, these three buttons and the exits show without scrolling. The help also holds the [trusted person](#trusted-person).

A long press on flust's icon offers "Respirer", which opens this screen straight away, after the unlock when the lock is on. The name and its icon say nothing of what flust is about. It is there once the onboarding is over ([0073](../decisions/0073-urge-from-the-icon.md)).

### Prendre un moment

A row of the "Parcours" tab opens the breathing and two of the exercises at any time, without an urge ([0074](../decisions/0074-more-ways-through-an-urge.md#update-2026-12-30-a-moment-at-any-time)):

- "Respirer", a large flower to touch: the same guided breathing, with the three rhythms under it. The rhythm is the same setting as on the emergency screen, and the phone's screen stays on for 20 minutes at most,
- "Relie l'onde", the puzzle,
- "Reviens ici", the five senses.

"Terminer" leaves each of them. There is no countdown, no plan and no "I held on". Nothing is recorded: this is not an urge, and the statistics, the backup and the export know nothing of it. No reminder, no notification and no link opens these screens.

### À lire

A row of the "Parcours" tab opens four short texts, one page each ([0076](../decisions/0076-short-texts.md)): a habit can lose ground, watching less already counts, an urge passes, and seeing a therapist is nothing to hide. Under the first three, "Ce qu'on sait" opens what the studies found, with their limits. Under the last one, "Où aller en France" opens on a phone set to France or one of its overseas regions.

Nothing is recorded, not even where the person stopped, and the first text always opens first. No reminder, no notification and no link leads there. The texts do not replace a professional, and one must read them before the first release.

### Lapse screen

The lapse screen opens when the user logs a lapse. It keeps total clean days and rank, restarts the streak, and offers optional questions. See [Relapse](relapse.md).

### Daily check-in

The check-in records:

- mood, from 1 to 5, shown as five faces,
- urge level,
- context chips,
- an optional note.

There is one check-in per local day, editable until local midnight. It never mentions a lapse. Home shows "Comment ça va aujourd'hui ?" or "C'est noté pour aujourd'hui" under the row of the rank, and, first on the screen, a calm card after several low mood check-ins, which opens the help resources (see [Relapse](relapse.md#special-cases)).

### Journal

A text journal. Each note has an optional title and its text, and keeps the day and the time it was written at. The journal tab lists notes under "Cette semaine", "Semaine dernière", then by month, and opens a note to edit or delete it. Writing prompts insert a starter line, such as "Ce qui m'a fait du bien : ". Notes are stored in the encrypted database.

The emergency screen always offers to open a new note, whatever the plan says.

### Reasons and plans editor

The user can edit their reasons, their risk moments and their if/then plans at any time after the onboarding, from the settings.

- Reasons: add, edit and remove, from the presets or in their own words, like the onboarding. At most 10.
- Risk moments: the chips of the onboarding.
- Plans: several "If ... then ..." plans, with the plan editor of the onboarding. At most 5, and always at least one. The first plan is the one the lapse screen adjusts; the emergency screen shows them all.

### Settings

The settings show only what works in this version:

- "Raisons et plans", with the number of plans.
- "Personne de confiance", with "Ajoutée" once there is one, never the name.
- "Rappels": the check-in time, else nothing when another reminder is on, else "Désactivés" when none is on.
- "Langue": the device language, French, English, Spanish or German, applied at once and stored.
- "Apparence": dark, the default, light or the phone's theme, applied at once and stored.

Under "Confidentialité":

- "Filtre", where the filter exists, with its state.
- "Verrouillage": the method, "Désactivé" or "En pause".
- "Mode discret": "Activé" or "Désactivé", which opens the discreet mode.
- "Tes données", a screen that groups the copies of the data and what erases it: "Sauvegarde", "Restaurer une sauvegarde", "Exporter tes données" and "Tout effacer".

Under "Ressources":

- "Besoin d'aide ?", which opens the help resources.
- "À propos": the version, the MPL-2.0 license, the privacy promise in one line, what flust is and does not do, fnyx-group, links to the website, the source code, the association, the support page and the privacy policy, the licenses and the error report ([About page](#about-page)).

"Tout effacer" erases every piece of data and the key after two confirmations, then returns to the onboarding. On Android, the content filter stays on with its YouTube level, which say nothing personal, so that erasing is not a way around the delay to turn it off ([0040](../decisions/0040-filter-delay.md)). On iOS, it also turns the filter off, with no wait, and says so before. If only that fails, flust opens as new and says how to remove the filter ([0057](../decisions/0057-ios-content-filter.md#update-2026-12-22-the-screens)). The discreet mode stays as it was ([0060](../decisions/0060-discreet-mode.md)). A request to turn it off is in the database and is erased with it. Exceptions the person adds, once flust offers them, will be erased too.

### Reminders

Local reminders, all off until turned on, each with a switch:

- Evening check-in, at a chosen time (21 h by default). Opens the check-in.
- Risk hours: before "In bed at night" (22:30) and on "The weekend" (Saturday 10:00), when those risk moments are chosen. Other risk moments have no time. They come at their moment even on a day that already has other reminders.
- New ranks: when the next rank is reached, in the daytime, never in the six hours after a lapse is logged.
- Harder hours: before the time that the [statistics](#statistics) found harder. It is in the list only once the person has said yes to that suggestion, and its time can be changed. A weekly one due on the day of the last message, below, takes its place.

Reminders thin out when the app is not opened, and stop after a week with one last message: "How are you doing these days?" There is no reminder after a lapse. See [0022](../decisions/0022-reminder-schedule.md).

Notification text is always neutral and never reveals what the app is about. It may show on the lock screen, depending on the device's settings: on Android, when sensitive content is shown on the lock screen, which most devices do by default; on iOS, when previews are shown. The permission is asked only when a reminder is turned on. A refusal leaves it off, with a way to the system settings. When notifications are no longer allowed, every reminder is turned off, and allowing them again turns none back on by itself.

### App lock

The app is locked with the device's own authentication: biometrics, with the device passcode as fallback. flust has no passcode of its own. The lock asks again after a chosen delay in the background: immediately, after 1, 5 or 15 minutes, or after 1 hour (1 minute by default). Turning it off or choosing a longer delay asks for the phone's own check, and a restore never changes a lock that is on. Attempts after the first two wait longer each time, up to an hour. Without a screen lock on the device, the lock is paused. See [0023](../decisions/0023-app-lock.md) and [0024](../decisions/0024-lock-wait.md).

In production builds, screenshots are blocked and the app switcher preview is hidden ([0025](../decisions/0025-screen-privacy.md)).

### Help resources

A list of help numbers, bundled with the app, chosen by the device region, with a tag to see another country. It lists the countries by name in the app's language, with "Another country" last:

- France: 3114 (suicide prevention, free, 24/7), 15 (SAMU), 112, and 114, a free text message line, 24/7, for deaf or hard of hearing people, or if you cannot speak safely. The same in Guadeloupe, Martinique, Guyane and La Réunion; Mayotte shows 3114 and 112 only, since no official page confirms 15 and 114 there.
- Belgium: the Centre de Prévention du Suicide (0800 32 123), the Zelfmoordlijn (1813), 112 and 101.
- Switzerland: La Main Tendue (143, day and night, anonymous; the call may cost a few centimes depending on the operator), 144, 117 and 112.
- Canada: 988 (call or text) and 911 where available, with the advice to dial the local police or emergency number where it is not.
- United States: 988 (call or text) and 911.
- United Kingdom: Samaritans (116 123), 999 and 112.
- Ireland: Samaritans (116 123), 112 and 999.
- Luxembourg: SOS Détresse (45 45 45, 11 am to 11 pm, until 3 am on Fridays and Saturdays) and 112.
- Monaco: 18 and 112 for the fire service, and 17 for the police.
- Germany: TelefonSeelsorge (0800 111 0 111, also 0800 111 0 222 and 116 123, free, day and night) and 112.
- Spain: Línea 024 (free, 24/7) and 112.
- Italy: Telefono Amico Italia (02 2327 2327, every day, 24 hours a day) and 112.
- Netherlands: 113 Zelfmoordpreventie (free, 24 hours a day, often in English too, from the Netherlands only) and 112.
- Portugal: 112.
- Mexico: Línea de la Vida (800 911 2000, free, 24 hours a day) and 911.
- Brazil: CVV (188, free, 24 hours a day) and SAMU (192).
- Colombia: Línea 106 (free, 24/7) and 123.
- Austria: TelefonSeelsorge (142, free, confidential, day and night), 112 and 144.
- Argentina: the national mental health crisis line (0800 999 0091, free, confidential, 24 hours a day) and 911, which does not work everywhere, with the advice to dial the local emergency number where it does not.
- Chile: the suicide prevention line (*4141, free, 24/7, from a mobile phone), to dial by hand, 131 and 133.
- Peru: Línea 113, option 5 (free, 24/7), 106 for the SAMU, which is not in every region, and 105 for the police.
- Any other region: 112, named as the official number when the device is set to an unlisted member of the European Union, otherwise with the advice to dial the local number.

Every region also shows a link to findahelpline.com, for helplines in other countries, which opens outside flust.

Buttons open the phone app or the messages app with the number filled in. A number with a star has no button, since an iPhone does not dial it from a link: the person dials it. flust sends nothing and records nothing. Each number keeps its official sources and the day it was checked, and is checked again every year ([0027](../decisions/0027-offline-help-resources.md)). The help resources open from the settings, from the emergency screen and from the low mood card, never from the lapse screen. They also open from the lock screen, without unlocking, and from the screens that say that flust fails, with nothing there that leads into the app.

### Trusted person

The user can keep one person they trust: a first name, a number and a text, all typed, without access to the contacts. In the help, after the professional lines, "Écrire à Léa" opens the messages app with the number and the text ready, and "Ou appeler Léa" the phone app. The urge screen has "Écrire à Léa" too, after the plans. The user sends or calls, never flust. The text, "Salut, tu as un moment ? J'aimerais te parler.", names neither flust nor the reason, and can be replaced by their own.

The person is added, changed and removed in the settings. They are in the encrypted backup, not in the export, and the help of the lock screen does not show them. Someone who has added nobody sees one plain button at the end of the help ([0075](../decisions/0075-trusted-person.md)).

### Errors and safe mode

A screen that fails shows a calm message with a retry and a way home, without any data from the failed state. After two launches in a row that stop before the first screen, flust opens in safe mode: try again, see and share the error report, or erase everything. Safe mode is also offered when an erase cannot be finished, or cannot be looked for, at launch. "Try again" then opens the app only once no erase is left to finish. It is offered too when the data still cannot be opened after a retry, because the phone's secure storage or flust's files cannot be reached. Each of these screens gives the [help numbers](#help-resources).

Errors go to a local, encrypted error report: the last 50, with their time, screen, error type and place in the code, never their message or any user content. "Rapport d'erreurs" in About, and safe mode, show the exact text before the share sheet opens. flust never sends it. See [0028](../decisions/0028-error-boundaries-and-safe-mode.md) and [0029](../decisions/0029-local-error-log.md).

### Encrypted storage

All user data is encrypted at rest. Keys are held by Keychain on iOS and Android Keystore on Android.

### Languages

French, English, Spanish and German. A phone in another language gets English ([0008](../decisions/0008-internationalization.md)).

## V0.2

### Content filter

The content filter blocks pornographic sites in the browsers and apps it can cover, which differ between Android and the iPhone. On Android, another profile of the phone, such as a work profile, is not filtered. The design is in [Content filter](content-filter.md).

- Android uses a local `VpnService` for DNS filtering. Only DNS lookups go through it: blocked ones are answered on the device, allowed ones are sent over DNS over TLS, or over DNS over HTTPS where a network blocks it, to Quad9, or to DNS.SB then Cloudflare when Quad9 does not answer ([0051](../decisions/0051-resolver-chain-dns-sb.md), [0069](../decisions/0069-filter-through-https.md)), and flust logs no query. The Android build requests `INTERNET` and `ACCESS_NETWORK_STATE` from this version, for the filter only ([0033](../decisions/0033-android-filter-network-access.md), [0041](../decisions/0041-filter-network-permissions.md)).
- iOS uses the Screen Time APIs (`FamilyControls`, `ManagedSettings`) with Apple's automatic adult filter and up to 45 of our domains. They need an entitlement from Apple. While the filter is on, private browsing is disabled in Safari, which flust says before each turning on. flust never asks for the access to Screen Time by itself, and shows the filter as inactive when it is gone. The filter itself does not block the removal of flust ([0057](../decisions/0057-ios-content-filter.md)).

The filter has two controls only, Filter and, on Android, Strict YouTube. While it is on, it always includes:

- adult site lists under permissive licenses, bundled with the app ([0039](../decisions/0039-filter-lists-and-licenses.md)),
- AI porn: nudify, deepfake and sexual AI chat sites,
- a strict mode that blocks the usual bypasses on Android,
- enforced SafeSearch on Google, Bing, DuckDuckGo, Brave Search, Ecosia and YouTube through DNS, on Android only, with YouTube moderate, or strict with the switch. `noai.search.brave.com`, which cannot be restricted, is blocked.

Turning the filter or Strict YouTube on is immediate. Turning either off waits 20 minutes, then asks once more, and the request expires after 10 minutes without an answer ([0040](../decisions/0040-filter-delay.md)). Moving the phone's date does not shorten the wait, on Android or on iOS, apart from one rare kind of restart on Android ([threat model](../security/threat-model.md)). flust says when the filter is inactive and why, on the filter screen and with a chip on home. A Licenses screen in About shows the license texts of the lists and of the app's libraries ([0043](../decisions/0043-third-party-licenses.md)). On the iPhone, it shows the libraries of the iPhone app and the sources of the 45 names its filter adds.

On the iPhone, "Apps bloquées", under the filter in the settings, blocks the apps, categories and sites that the person chooses in Apple's picker, until they remove them. flust never knows which ones. Adding is immediate, and removing takes the same wait as the filter ([0071](../decisions/0071-block-apps-on-iphone.md)).

On the iPhone too, "Empêcher de supprimer des apps", under the switch of the filter, keeps every app from being deleted, flust included. It is off at first. Turning it on is immediate, and turning it off takes the same wait as the filter. Each works without the other ([0077](../decisions/0077-keep-apps-on-iphone.md)).

The onboarding gets a filter step, with a "Plus tard" choice. On Android it shows Google Play's disclosure before the VPN consent, and on iOS what the filter changes, before the access to Screen Time ([0042](../decisions/0042-filter-onboarding-and-disclosure.md)).

## V0.3

### Statistics

- a calendar of clean days,
- streak history,
- urges held,
- frequent contexts,
- risky hours.

They are on Android and iOS, on a screen opened from the "Parcours" tab. The streak in progress and the total of clean days follow the calendar, with a line that says what each of them counts, since they can differ. It shows from the first day. The calendar shows one month at a time, its clean days like the week strip, and a day with a lapse with a grey ring, never a cross or red. The streaks are listed latest first, with their dates and length, and no record. The urges held are the times the person pressed "J'ai tenu", in all and this month, in one sentence with no percentage and no target. A visit left without an answer is never said to be held or lost, and one opened again within 20 minutes counts once, which a line under the sentence says. Frequent contexts count the risk moments of lapses and check-ins, and the places of lapses. Risky hours count lapses and visits to the emergency screen in six slots of four hours. Contexts and hours show from three events, and say there is not enough data yet before. Everything is computed on the phone, and the journal is never read ([0059](../decisions/0059-statistics.md)).

Under the hours, a card can suggest one reminder: "Le dimanche, c'est souvent plus dur entre 20 h et minuit.", what was counted, then "Tu veux un rappel juste avant, le dimanche à 19 h 30 ?", with a yes and a no. It needs lapses or visits to the emergency screen at that time on four of the last eight weeks for a weekday, or on sixteen days spread over the weeks for any day, and at least half of all of them. It never shows in the six hours after a lapse is logged. The same time is never suggested twice, and another one waits eight weeks ([0072](../decisions/0072-reminder-suggestion.md)).

### Discreet mode

A neutral notebook, "Carnet", in place of flust on the home screen, chosen in the settings. On Android the icon and name change on the home screen and in recent apps, and the small icon of notifications becomes the notebook. On iOS only the icon changes. The name flust stays at the top of notifications, in the phone's settings and on the store, and the screen says so. The app closes on Android as the icon changes. Erasing everything keeps the notebook. The action of a long press on the icon stays, under the notebook. Inside the app, nothing changes ([0060](../decisions/0060-discreet-mode.md)).

### Yearly seals

After Ocean, every additional 365 total clean days adds a seal to the rank: "Océan, an II" at 730 days, "an III" at 1095. Home and the "Parcours" tab count toward the next seal with a bar of the current year, a violet unlock screen shows each new one, and the rank reminder announces it. See [Ranks](ranks.md#after-ocean) and [0061](../decisions/0061-yearly-seals.md).

### Data management

- encrypted backup, protected by a passphrase, the check and the restore of a backup ([0054](../decisions/0054-encrypted-backup.md)),
- export.

The backup is in the settings, under "Tes données", on Android and iOS. It saves the encrypted file where the person chooses, with the system's "save as" dialog, or on iOS its export dialog. The restore opens a backup with the system's "open" dialog, from the welcome screen or the settings, and replaces all the data once the file and its content are checked. "Vérifier une sauvegarde", in the settings, opens a backup with its passphrase and makes sure that flust could restore it, then says when it was made. It changes nothing ([0054](../decisions/0054-encrypted-backup.md#update-2027-01-01-check-a-backup)). A backup made on one platform opens on the other ([0054](../decisions/0054-encrypted-backup.md#update-2026-12-18-the-backup-on-ios), [0062](../decisions/0062-ios-argon2id.md)).

The export is a readable copy, not encrypted, that the person asks for: one JSON file with the journey, lapses, urges, check-ins, journal, ranks, reasons, risk moments and plans, its dates in local time and the choices written out in the app's language. A warning comes first: anyone who can open the file can read it, and the chosen folder may sync to a cloud. A sheet asks once more, then the app lock when it is on. It is in the settings and saves with the system's "save as" dialog, like the backup. On iOS, the system's export dialog copies a temporary copy of the file, deleted once saved ([0055](../decisions/0055-readable-export.md#update-2026-12-15-the-export-on-ios)).

### Help resources

Ten more countries in the help resources: Luxembourg, Monaco, Germany, Spain, Italy, the Netherlands, Portugal, Mexico, Brazil and Colombia ([Help resources](#help-resources)). Austria, Argentina, Chile and Peru followed. Countries whose numbers no official page of their own confirms stay under "Another country" ([0027](../decisions/0027-offline-help-resources.md#update-2026-12-14-more-countries)).

### About page

A fuller page about flust and fnyx-group, beyond the short "À propos" of V0.1. Its text comes from fnyx-group.org, so that the app and the site say the same thing:

- what flust is: a free app to help quit porn;
- what it does not do: no account, everything on the phone and encrypted, no ads, no analytics and no third-party code that sends data. On Android, it adds that the filter uses the Internet only to pass on the phone's DNS lookups, never the person's data ([0033](../decisions/0033-android-filter-network-access.md));
- fnyx-group: a non-profit association under the French law of 1901, its purpose, its volunteer members, and nothing for sale;
- links to the association page, the support page and the privacy policy of fnyx-group.org, next to the website and the source code. Both stores ask for the policy inside the app. It opens in French when flust is in French, and in English otherwise, which the link says in Spanish and in German.

The legal details of the association (RNA, SIREN, seat) are not copied into the app: the association page of the site holds them, so there is one place to keep up to date. The support page is linked rather than the contact address, since it asks people not to send extracts of their journal. Like the other links, they open outside flust, which sends nothing.

## V1.0

The first version meant for the App Store and Google Play, under the fnyx-group organization. It adds:

- three breathing rhythms and three exercises on the emergency screen, with the breathing and two of the exercises also open without an urge, from "Parcours" ([0074](../decisions/0074-more-ways-through-an-urge.md)),
- a trusted person to call or write to ([0075](../decisions/0075-trusted-person.md)),
- app blocking on the iPhone ([0071](../decisions/0071-block-apps-on-iphone.md)),
- four short texts, "À lire" ([0076](../decisions/0076-short-texts.md)),
- Spanish and German ([0008](../decisions/0008-internationalization.md)).

They are described above, with the screens they belong to. What is left before the release is in [Release](../development/release.md). The Android build ships a supported OpenSSL, 3.5 LTS, built from source ([0058](../decisions/0058-openssl-build.md)).

## Ideas

Ideas are not planned for a version. They may be planned later.

### Video journal

Kept as an idea since December 2026: its own recorder and player, in Kotlin and Swift, and the camera and microphone permissions cost more than the journal brings over written notes. The design is in [0053](../decisions/0053-video-journal-encryption.md). The code of the encrypted video format was removed from the app and can be found in the history ([0053](../decisions/0053-video-journal-encryption.md#update-2026-12-28-the-video-code-is-removed)).

An encrypted video journal. Videos would be recorded in the app and stored encrypted on the device. The recording would be encrypted before it reaches the disk, and each video would have its own key ([0053](../decisions/0053-video-journal-encryption.md)). It would come to Android first.

- A video lasts at most 10 minutes and takes at most 256 MiB. Recording needs 200 MiB of free space to start, and stops under 100 MiB. What was recorded is kept, and the person is told why it stopped.
- Recording stops, and keeps what was recorded, when the phone locks and when flust leaves the foreground, which covers a call answered from the call screen.
- The camera and the microphone are asked for only when the person first records. If they refuse, flust explains why it needs them, and the text journal stays available.
- The journal shows notes and videos, with a filter for either. Videos have no thumbnail.
- Deleting a video deletes its key first, then its file.

### Video from a good day

The person can mark a video as a good day, and take the mark off. flust never marks or picks one itself.

- The emergency screen shows "Watch a video from a good day" only when at least one video is marked and its file is still there.
- With one marked video, the button opens it. With several, it opens their list, and the person chooses.
- On the emergency screen, a video starts without sound, with a button to turn the sound on.
- No video is shown before the app lock is passed. The emergency screen is behind the lock today, and the rule holds if that changes. When flust locks again, playback stops and the video is hidden.

### Suggestions from patterns

What the statistics show could also help in time. The journal would never be read, and everything would stay on the phone.

- A plan suggested for the hour or the context where urges and lapses come most often. The reminder for the hour is done ([Statistics](#statistics)).
- After frequent lapses over a long period, a gentle suggestion to talk to someone, with a link to the help page.
