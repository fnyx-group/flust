# 0057 iOS content filter

## Context

[0038](0038-content-filter.md) chose Screen Time for the iPhone filter, with Apple's automatic adult filter and at most 45 of our domains. Apple must approve the Family Controls (Distribution) entitlement for each identifier that ships it, and the requests take weeks. The identifiers are therefore decided before the code, so that all of them are requested at once.

What Apple's documentation says, read on 2 December 2026:

- The adult filter blocks adult content, and "Your app can block up to 50 web domains and specify up to 50 web domains exceptions at once" ([auto](<https://developer.apple.com/documentation/managedsettings/webcontentsettings/filterpolicy/auto(_:except:)>)). A developer saw blocking stop without any error above 49 ([Apple forums](https://developer.apple.com/forums/thread/730444)).
- "Setting any filter policy besides `.none` will disable Safari private browsing" ([blockedByFilter](https://developer.apple.com/documentation/managedsettings/webcontentsettings/blockedbyfilter-swift.property)).
- With individual authorization, "the system removes any restrictions that prevent the user from bypassing parental controls so the user can delete an authorized app" ([requestAuthorization](<https://developer.apple.com/documentation/familycontrols/authorizationcenter/requestauthorization(for:)>)).
- Each Screen Time extension needs the same request as the app ([Requesting the entitlement](https://developer.apple.com/documentation/familycontrols/requesting-the-family-controls-entitlement)).

Our lists hold about 304,000 domains, so the iPhone cannot take them. The AI list alone has 53 names, 8 more than the cap.

## Decision

### Architecture

- flust asks for individual authorization, which the owner of the phone confirms. It asks only after a tap, never at launch.
- One `ManagedSettingsStore` holds the whole filter: `webContent.blockedByFilter`, set to `.auto` with at most 45 of our domains. The system applies it, whether flust runs or not.
- No extension ships. Shield extensions only dress and answer shields, the monitor only runs schedules and the report only shows usage. flust uses none of these.
- The code is Swift, in `modules/flust-filter`. `ios.entitlements` in `app.json` sets the entitlement, with no config plugin.
- At launch, flust reads the authorization and the store. When the filter should be on and either says otherwise, it shows the filter as inactive.
- flust never asks for the Family Controls App and Website Usage capability, which can reveal the domains visited.
- Nothing blocks the removal of flust in 1.0. Apple's setting covers every app on the phone, and individual authorization does not guarantee it. Since then, the person can turn that setting on, apart from the filter ([0077](0077-keep-apps-on-iphone.md)).
- Turning the filter off in flust follows the delay of [0040](0040-filter-delay.md). On iOS it does not trust the date either ([update of 0040](0040-filter-delay.md#update-2026-12-22-the-wait-on-ios-without-the-date)).

### Identifiers

| Target  | Identifier                | Entitlement                           | App Group | Minimum iOS | Family Controls (Distribution) |
| ------- | ------------------------- | ------------------------------------- | --------- | ----------- | ------------------------------ |
| App     | `org.fnyxgroup.flust`     | `com.apple.developer.family-controls` | None      | 16.4        | Approved, 24 December 2026     |
| Dev app | `org.fnyxgroup.flust.dev` | `com.apple.developer.family-controls` | None      | 16.4        | Approved, 24 December 2026     |

Individual authorization needs iOS 16.0. 16.4 is the minimum of Expo SDK 58. The dev app is on the list because the `development` profile of EAS signs ad hoc, which needs Distribution according to a reply on [Apple's forums](https://developer.apple.com/forums/thread/817511).

### What the person is told

- The activation screen says, before the person turns the filter on, that Apple's adult filter disables private browsing in Safari while it is on. The filter cannot be turned on from a screen that does not say it.
- The iPhone wording is: "flust turns on Apple's adult filter and adds up to 45 sites. While it is on, private browsing is disabled in Safari. It stops the impulse, and you can remove it in Settings."
- The privacy claim is: "flust sends nothing. The adult filter is Apple's, and works under Apple's own terms." flust never says that nothing leaves the phone.

### Choosing the 45 domains

The choice comes from the files of `lists/` alone, so the same files always give the same 45 names.

1. The candidates are the names of the AI nudify category that the build step produces: every source and our own list, without the exceptions.
2. A candidate that Apple's filter blocks by itself, in a test on a real iPhone, is left out. A candidate without a test result stays in.
3. The rest is sorted by what the site is for, the most harmful to others first:
   1. removes the clothes of a person in a picture,
   2. puts a person's face into other pictures or videos,
   3. makes sexual pictures or videos of invented people,
   4. offers sexual AI chat,
   5. anything else.
4. Within a group, the names are in alphabetical order, as ASCII.
5. The first 45 are kept. When fewer than 45 remain, the free places go to the sites of the test set that Apple's filter lets through, in the order of that set.

A site that fits several groups takes the first. A name and its subdomain are two candidates until a test shows that blocking a name also blocks its subdomains. The subdomain is then left out.

Lot 3 adds the file that records, for each candidate, its group, its source, the day it was checked and the test result with its iOS version. The build fails on a candidate without a group and on more than 45 names. The tests are done again for each major version of iOS.

### Storage and cryptography

| What                                      | Where                                                        |
| ----------------------------------------- | ------------------------------------------------------------ |
| Filter wanted on or off, waiting request  | The encrypted database                                       |
| Active policy and its domains             | Apple's Managed Settings store, which flust does not encrypt |
| The chosen domains, as readable names     | The app itself, since Apple's API takes names and not hashes |
| Browsing, lookups, data shared by a group | Nowhere                                                      |

Erasing everything also clears the store. The filter adds no cryptography of our own, so nothing to the declaration ([Release](../development/release.md#encryption-export)). These would:

- the iOS 26 URL filter, with its private lookups, or a DNS or TLS client of our own;
- a settings file encrypted by flust, even with CryptoKit;
- an extension that opens the database, which would ship SQLCipher a second time.

### Rejected

- iOS 26 URL filter: the one way found to apply lists of this size, but it needs a server that answers private lookups (PIR). To revisit after 1.0.
- Content filter extension: supervised devices and child accounts only ([TN3134](https://developer.apple.com/documentation/technotes/tn3134-network-extension-provider-deployment)).
- Local VPN: "Do not use a packet tunnel provider to implement a network content filter" ([TN3120](https://developer.apple.com/documentation/technotes/tn3120-expected-use-cases-for-network-extension-packet-tunnel-providers)).
- Blocking apps: Apple allows up to 50, but flust has no list of apps to block. Since then, the person chooses them ([0071](0071-block-apps-on-iphone.md)).

## Consequences

- The iPhone blocks what Apple's filter blocks, plus 45 names. It forces no SafeSearch, and at least 8 of today's AI names are left out unless Apple's filter already blocks them.
- The filter can be removed in Settings with no wait, and flust only sees it when it opens.
- An extension added later needs its own identifier, and its own request to Apple if the team's approval does not cover it.
- EAS turns off a capability that the project does not declare. Now that Family Controls is enabled, no iOS EAS build may run from a commit whose `app.json` does not have the entitlement ([Release](../development/release.md#iphone-entitlement)).
- CI builds iOS without signing, so it cannot prove the entitlement. Lot 3 adds a check of the prebuilt entitlements and of the absence of extensions.
- Still open, for a real iPhone: what Apple's filter covers, in which browsers, and whether it contacts Apple; whether the status is reliable after a removal in Settings; whether the store survives an uninstall or enters backups; whether the 50 domains count per store or per app.

## Update, 2026-12-19: the 45 domains

The domain selection of lot 3 is in place, before the Swift module that applies it.

- `lists/ios/candidates.txt` records each candidate: its group, the files that bring it into the AI nudify category, the day it was classified, and Apple's test result with its iOS version, `untested` until a test on a real iPhone. A `subdomains` line records the test of whether blocking a name blocks its subdomains, `untested` too, so `chub.ai` and `venus.chub.ai` are two candidates.
- The sources say nothing of a name but its category. A group therefore comes from flust's own review, as for JanitorAI and chub.ai, or from the name when it says what the site does, such as `undress` or `deepswap`. When it does not, the group is 5 and the comment says so. No site was visited.
- `scripts/lists/ios.ts` applies rules 2 to 5 and the subdomain rule, as a pure function with its tests. When the subdomain is left out, its parent takes its place: the parent sorts at the first place, by group then by name, of its own and of the subdomains it covers, so that a subdomain in group 1 under a parent in group 5 never leaves both out. The repository has no file of the test set yet: the filling of free places is tested on fixtures, and the build passes no test set.
- Rule 5 fills free places with the adult and AI nudify sites of the test set only. Its most visited sites are there to catch false positives and are never blocked, even when Apple's filter lets them through. Each site of the test set carries its category, and the function itself leaves out every site that is not adult or AI nudify.
- `scripts/build-lists.ts --ios` writes the 45 names into `modules/flust-filter/ios/FilterDomains.swift`, a Swift array that the filter's pod will compile, so that the iPhone app holds the readable names with nothing to load at run time, and neither the APK nor the JavaScript bundle holds them. The file is committed, and a test fails when it differs from what the lists give. `pnpm test` and `scripts/build-lists.ts --ios` fail on a candidate without a line or a group, on a line that is no longer a candidate, on sources that are not the files bringing the name, and on more than 45 names. The Android build passes only `--out` and does not read the candidates.
- On 19 December 2026, the 53 candidates all come from aegis's `ai-adult`: 17 in group 1, 4 in group 2, 13 in group 3, 8 in group 4 and 11 in group 5. With no test result yet, the 8 left out are the last 8 of group 5 by name: `kupid.ai`, `muah.ai`, `nastia.ai`, `nextpart.ai`, `pephop.ai`, `uncensored.ai`, `unhinged.ai` and `unstable.ai`.
- The iPhone's Licenses screen shows the license of the sources of the 45 names, aegis today, as the [update of 0043](0043-third-party-licenses.md#update-2026-12-19-the-iphone-filter-lists) says.

## Update, 2026-12-22: the Screen Time module

The Swift module of lot 3 is in place, before the wait and the screens that use it. Nothing in the app asks for the authorization or turns the filter on yet, and the iPhone shows nothing new. Apple had not granted the entitlement then: it did on 24 December 2026.

- `ScreenTimeFilter.swift` holds the rules and `SystemScreenTime.swift` the calls to Apple, behind two small protocols, so that the rules are tested on a simulator ([0063](0063-ios-unit-tests.md)). `FlustFilterModule.swift` gives JavaScript four functions: read the state, ask for the authorization, turn on, turn off. Creating the module reads nothing from Screen Time.
- The state is the authorization (`not-determined`, `denied`, `approved` or `unknown`) and what the store holds: `none`, `current` for Apple's adult filter with exactly the names of this version, or `other`, such as the names of an earlier version.
- Turning on refuses more than 45 names or none, and refuses without the authorization, which it never asks for itself. It then reads the store again and fails when the policy is not there, since Apple's setter reports no error. It then takes back what it wrote: the store is cleared, or gets back the policy it held before, since clearing that one would turn a filter off without its wait. It reads that policy back too, and says `not-restored` when it differs, or `not-cleared` when the store could not be cleared. A filter turned off while it is being turned on stays off.
- Apple's errors become `canceled`, `no-passcode`, `no-account`, `offline`, `restricted`, `conflict` and `unavailable`. Anything Apple does not document for a request is `unavailable`. flust's own are `not-authorized`, `bad-domains`, `not-applied`, `not-cleared`, `not-restored` and `interrupted`. No code or message names a site, and the module logs nothing.
- Turning off clears the whole store, whatever the authorization, then reads it again. Erasing everything calls it on iOS once the database, its key and the reminders are gone, before the error log and the erase marker. A store that still holds a policy makes the erase fail, like any other step, and the next launch finishes it ([0053](0053-video-journal-encryption.md)). An erase that could not delete the data leaves the filter on.
- When the data cannot be read, "Tout effacer" on that screen also clears the store, after the data and within the 3 seconds of an erase step. Until 28 December 2026, it wrote no marker and kept the error log ([0029](0029-local-error-log.md#update-2026-12-28-the-reset-erases-the-log-too)). When the store cannot be cleared, flust says that storage is unavailable and offers to try again.
- What this leaves to the step of the screens:
  - A filter can be there and not wanted by the database, and the launch check must handle it. It happens after that failure, and after an erase of unreadable data that only partly succeeded or was cut short: trying again, or the next launch, then opens flust as new without clearing the store.
  - It also happens after the restore of a backup, which leaves the store as it is and does not hold the filter's state ([0054](0054-encrypted-backup.md)). The filter must not be cleared then without its wait, or a restore would be a way around it.
  - After any failure to turn on, a policy may still be active, such as one that flust put back and cannot read. The screens must read the state then, and never take the failure for a filter that is off.
  - Each call must be awaited before the next one.
- `ios.entitlements` in `app.json` has `com.apple.developer.family-controls` for both identifiers. What it means for the builds on EAS is in [Release](../development/release.md#iphone-entitlement).
- `scripts/check-ios-release.sh` also reads the prebuilt project. It fails when a configuration of the app is not signed with exactly this entitlement, on a target other than the app, and on a built app that holds an extension.

Two points of Apple's documentation, read on 22 December 2026, do not fit this record. The [update on the screens](#update-2026-12-22-the-screens) decides what flust does about them:

- The launch check reads the authorization. Apple says that "the initial value is always `notDetermined`", and that "the system sets this property only after a call to `requestAuthorization(for:)` succeeds", until the app exits ([authorizationStatus](https://developer.apple.com/documentation/familycontrols/authorizationcenter/authorizationstatus)). Read as written, a launch cannot tell an authorization that still holds from one that was removed without calling it again. On Apple's forums, two developers report that a removal in Settings does not change the status while the app runs, and one of them that it reads `notDetermined` after a relaunch ([747915](https://developer.apple.com/forums/thread/747915)). Another says that it changes only after a wait or a restart ([746701](https://developer.apple.com/forums/thread/746701)). flust has not checked these reports.
- flust asks only after a tap. Apple says to call `requestAuthorization(for:)` "when your app first launches", and that it no longer asks an individual who has already authorized the app ([requestAuthorization](<https://developer.apple.com/documentation/familycontrols/authorizationcenter/requestauthorization(for:)>)).

On the iOS 26.5 simulator, tried once on 22 December 2026 in a test bundle without the entitlement or the authorization, the status read `notDetermined`, a policy written to the store read back as nothing, clearing the store worked, and no error or crash came. That says nothing of an authorized iPhone.

Also open, for a real iPhone:

- Whether the names written read back from the app. Apple says of a domain's name that, outside an extension that dresses shields, "the value is `nil`" ([domain](https://developer.apple.com/documentation/managedsettings/webdomain/domain)). The module therefore also compares the domains as Apple's own values. If the store gives back neither the names nor equal values, turning on always fails with `not-applied`, and the check has to change before the screens.
- Whether the store reads back at once what was just written or cleared.
- What the store still holds, and whether flust can still clear it, once the authorization is removed in Settings.

The last point has a cost that the owner weighs before the screens are built. If the store kept a policy that flust can no longer clear, erasing everything would never finish. flust would then open nothing but the failure screen and safe mode, at every launch, until it is removed and installed again.

## Update, 2026-12-22: the wait without the date

The delay of [0040](0040-filter-delay.md) no longer trusts the date on iOS after a restart of flust, which lot 3 had to fix before the filter ships. It counts on the phone's elapsed clock alone, with no new identifier and no new native code. The date can only end a request sooner, never the wait ([update of 0040](0040-filter-delay.md#update-2026-12-22-the-wait-on-ios-without-the-date)).

## Update, 2026-12-22: the screens

The iPhone has the filter: the row in the settings, the filter screen, the chip on home and the step of the onboarding. It was built before Apple granted the entitlement, on 24 December 2026, and before an iPhone ran it, on 25 December 2026.

The owner decided three points on 22 December 2026.

1. **At launch, flust only reads the state, and never asks for the authorization.** The request comes only after a tap. This closes the second point above. If `authorizationStatus` always starts at `notDetermined`, as Apple's text reads, flust cannot confirm an active filter after each launch, and says that. Only a real iPhone can tell, so that point stays open.
2. **Erasing everything keeps clearing the filter with no wait on iOS.** Android keeps its filter on. The erase screen, its last confirmation and the one for data that cannot be read say on iOS that the filter, if it is on, is turned off too.
3. **An erase whose only failure is Apple's store keeps nobody out.** The data is gone, so flust opens as new. This closes the cost described above. It replaces what the module's update says of a store that still holds a policy.

### What flust can confirm

On 22 December 2026 the owner added a rule: everything is as realistic as possible, so flust states only what it knows. When the filter should be on, it shows one of these:

| The authorization reads as | The store holds | What flust says                                                                                                                                | Button                    | Settings | Home            |
| -------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | -------- | --------------- |
| Approved                   | A filter        | "The filter is on."                                                                                                                            | None                      | On       | Nothing         |
| Approved                   | Nothing         | "The filter is not protecting." It is no longer in Screen Time                                                                                 | "Turn the filter back on" | Inactive | Filter inactive |
| Denied                     | Anything        | "The filter is not protecting." "flust no longer has access to Screen Time."                                                                   | "Turn the filter back on" | Inactive | Filter inactive |
| Anything else              | A filter        | "flust can't confirm that the filter is protecting." "The filter's setting is still there, but flust can't confirm its access to Screen Time." | "Check access"            | To check | Filter to check |
| Anything else              | Nothing         | "flust can't confirm that the filter is protecting." "flust can't confirm its access to Screen Time."                                          | "Check access"            | To check | Filter to check |

- "Check access" there shows the notice about private browsing, makes the request, then turns the filter on again. Apple says that once an individual has authorized the app, another call to the request "will not prompt with an alert again, but instead silently succeed" ([WWDC22, What's new in Screen Time API](https://developer.apple.com/videos/play/wwdc2022/110336/)). The sheet therefore says that the iPhone may ask, not that it does.
- The iPhone says "The filter is on.", and never that it protects the phone. flust knows its access and what the store holds. Apple says: "The system doesn't guarantee that the settings you specify govern the device's behavior" ([ManagedSettingsStore](https://developer.apple.com/documentation/managedsettings/managedsettingsstore)).
- After an erase that could not clear the store, flust says that it could not turn Apple's filter off and that it may still be on. It does not say that it is on.
- "Denied" counts as the access being gone. Apple documents it as a request that was denied, and says that after a revocation by the app "the system no longer enforces restrictions" ([revokeAuthorization](<https://developer.apple.com/documentation/familycontrols/authorizationcenter/revokeauthorization(completionhandler:)>)). That a removal in Settings does the same, and reads as denied, is still to be checked on an iPhone.

The same rule applies to a filter that should be off. "The filter is off." shows only when nothing says otherwise:

| The authorization reads as | The store holds                                         | What flust says                                                                                                                                         | Button         | Settings | Home    |
| -------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | -------- | ------- |
| Approved                   | Nothing                                                 | "The filter is off."                                                                                                                                    | None           | Off      | Nothing |
| Denied                     | Nothing                                                 | "The filter is off."                                                                                                                                    | None           | Off      | Nothing |
| Denied                     | A filter                                                | "The filter is off." After a confirmed turning off, also "It can come back if you give flust access to Screen Time again."                              | None           | Off      | Nothing |
| Anything else              | A filter                                                | After a confirmed turning off, "flust can't confirm that the filter is off." With no choice in the database, the filter counts as wanted (next section) | "Check access" | To check | Nothing |
| Anything else              | Nothing                                                 | "The filter is off."                                                                                                                                    | None           | Off      | Nothing |
| Anything else              | Nothing, in the run where the turning off was confirmed | "flust can't confirm that the filter is off.", until the access reads as approved or as denied                                                          | "Check access" | To check | Nothing |

- Without its access, flust may read as empty a store that is not. An empty store is therefore no proof just after a turning off. At the next launch it shows as off: somebody who never turned the filter on, or who turned it off earlier, must not meet a doubt at each launch. This is a limit: if the store can be neither read nor cleared until the access is confirmed, a filter that is still there shows as off after a relaunch, and as on once the access reads as approved.
- "Check access" after a turning off is not the same button. The filter is not wanted, so it never turns it on. After the tap, it makes the request, reads the access, and clears the store again if the access reads as approved, since the person has already waited and confirmed. No sheet shows, as nothing is turned on. If a reading has found the filter on in between, it clears nothing, and turning it off takes a new request.
- "It can come back" says only what flust knows: the filter is still in the store, and counts again if the access reads as approved. Whether Apple then applies it again is to be checked on an iPhone.
- An erase keeps its own rule. It believes the module when the store reads as empty, so with a store that can be neither read nor cleared it ends as if the filter were gone. Which screen it should show there waits for a real iPhone. If the access is confirmed later, the filter shows as on and takes the wait. Since 24 December 2026, this limit also covers an erase during a request, which clears the store without waiting for the answer: flust may then show the filter as off while it is still there. Until then, that erase ended on the screen that says that the filter may still be on.

What Settings calls the list is known in English from Apple: "One in Screen Time, under the Apps with Screen Time Access List and one in per app settings, labeled as Screen Time Restrictions", and people "can choose to deauthorize the app from Family Controls via either of these switches" ([WWDC22](https://developer.apple.com/videos/play/wwdc2022/110336/), for iOS 16). The English text names Settings, Screen Time and Apps with Screen Time Access. No page of Apple was found with the French name, nor with either name on the iOS of today, so the French text only says to look for Screen Time and to remove flust's access.

### What flust wants

- The encrypted database holds whether the filter should be on, under the setting `filter-wanted`. A backup leaves it out, like the waiting request.
- Only flust writes to its store, and only after a tap. A filter found there and of which the database says nothing therefore counts as wanted, and turning it off takes the request, the 20 minutes and the confirmation. This covers the restore of a backup and an erase that left the filter. flust never clears it by itself.
- The database tells a filter that was turned off from one it says nothing of, as on a new install, after an erase or after a restore. Once the person has waited and confirmed, a filter still in the store counts as wanted again only if the access reads as approved. Until then flust says that it cannot confirm that the filter is off. Otherwise a status that never settles would bring the filter back at each launch, without end.
- The exception decided by the owner on 22 December 2026 is a filter found while the authorization reads as denied: it does not count as wanted, and the filter shows as off. Otherwise a store that flust cannot clear without its access would bring the filter back after each turning off, for good. It counts as wanted once the access is back with the filter still in the store. This opens no way around the wait: a filter that the database already wants stays wanted while the access is denied, and removing the access in Settings already takes no wait.
- Turning on first forgets a saved turning off, then saves that the filter is wanted as soon as the store has it, before reading it again. Apple may apply the filter after flust has given up on it or was closed: it then counts like one that the database says nothing of, and takes the wait. If flust cannot forget the turning off, it does not turn the filter on, and says so.
- flust saves that a filter found in the store counts as wanted only when it shows it, after the repeated readings below. The first reading of a launch says not determined even when the access was removed. If the status settles as denied later than that, the filter has already counted as wanted: it shows as inactive, and turning it off works.
- Turning off saves first that the filter is not wanted, then clears the store. If flust is killed in between, or if the store keeps the policy, the next reading that finds the filter with an approved access takes it as wanted again. The filter stays, and its request with it. After the confirmation, flust says that the filter is off only if the access reads as approved or as denied, and that it stays on only if it then reads as on. If the access reads as anything else, the state says that flust can't confirm that the filter is off, and the request ends, since it was applied as far as flust can. If Screen Time does not answer at all, the same sentence shows under the state, and the request stays.
- Reading, turning on and turning off wait for one another, and each is given up after 3 seconds. A call given up before it began never begins, so a late clear cannot turn off a filter turned on since.
- The request has no time limit, since the person answers it. It waits for the calls asked before it, but no call waits for it. Before 24 December 2026, they all did: an erase during a request that Apple never answered gave up clearing the store, and flust said that the filter may still be on even when it had never been turned on.
- A second request while one has no answer takes the answer of the first. This can happen once the database was opened again meanwhile, as after an erase or a restore, or once the person took the first wish back in the onboarding ([below](#update-2026-12-24-a-request-that-takes-long)). Were it made after the first, a refusal would be followed by another dialog, even in a journey erased since, where nobody asked for one. If Apple never answers, the filter cannot be turned on until flust restarts.
- An erase stops the filter first. A turning on that still waits for the person's answer to the system's dialog then goes no further: whatever the answer, it applies nothing, reads nothing and shows nothing, so the new journey does not find a filter it did not ask for. The erase clears the store during the request. Whether Apple's store really clears then is still to be checked on an iPhone.
- The policy of an earlier version shows as on too, under the same condition. Its names stay those of that version until the filter is turned off and on again.

### A status that settles late

flust reads the state when it opens, when it comes back to the foreground and when a screen that shows the filter comes into focus. A reading that would show the filter as inactive, or as one that flust cannot confirm, is not shown at once: flust reads again three times, one second apart, and shows it only if the last one still says so. Until then it keeps what it showed, or "Checking the filter." after a launch, with no chip on home and no value in the settings. A reading that shows the filter as on is taken at once. A reading that fails among those three is one more doubt: it neither ends them nor changes what shows, unless it is the last. When Screen Time does not answer, or when the database cannot say whether the filter was wanted, flust says that it cannot tell, with a button that reads again. While it does, the screen says "Checking the filter.", then what it found, even when it still cannot tell.

The status may also settle long after a launch. While flust shows the filter as inactive, not confirmed or not known, it reads again every 5 seconds, in the foreground and as long as a screen shows the filter. The readings wait for one another, and VoiceOver reads the state again only when it changes. After an accepted request too, flust reads the status up to three more times, one second apart, before it says that the filter could not be turned on. Apple says only that a request that succeeds sets the status.

### Turning on

- The filter screen always shows the notice in a sheet first, for the switch, "Turn the filter back on" and "Check access" alike. The one exception never turns the filter on: "Check access" after a turning off, above. The onboarding step shows it above its button. The function that turns the filter on refuses without it, so no other path exists.
- The system's dialog opens once the sheet is gone, since iOS cannot show it over a closing sheet. If the sheet has not said so after 1.5 seconds, nothing is asked and the screen offers to try again.
- flust makes the request even when the status reads as approved, since the status can be late. Apple says that it does not ask again a person who has authorized the app.
- After any failure, flust reads the state before it says anything. If the filter is on, it says so. Otherwise it says what to do, from what Apple documents for each error: set a passcode, check that the iPhone has a valid Apple Account, connect it to the internet, remove the access of the other parental control app, or try again. That message goes once the filter reads as on. If the filter was turned on, or may have been because the answer came too late, and flust cannot confirm it, the state says so and no failure shows. A request that ends with a status that is neither approved nor denied is not said to be a missing access. A dialog that the person closed is not an error. `unavailable`, `bad-domains`, `not-applied`, `not-cleared`, `not-restored` and `interrupted` share one message, since the person can only try again.

### Every end of an erase

The order is that of [0053](0053-video-journal-encryption.md): the marker, the reminders, the data and its key, the filter, the error log, then the marker goes. "Left" means that clearing the store failed or took more than 3 seconds. The erase of data that cannot be read ends in the same ways ([0029](0029-local-error-log.md#update-2026-12-28-the-reset-erases-the-log-too)).

| What happens                                                                | What the person sees                                                                                                     | Marker          | Next launch                                                                                    |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------- | ---------------------------------------------------------------------------------------------- |
| Everything goes                                                             | flust as new                                                                                                             | Removed         | Opens as new                                                                                   |
| Only the filter is left                                                     | A screen says that it may still be on, how to remove it in Settings, and offers to try again or to continue, then as new | Removed         | Opens as new, then what the access allows (below)                                              |
| The filter is left, and the reminders, the error log or the marker too      | The erase failed, as before                                                                                              | Stays           | Erases again                                                                                   |
| The data could not be erased                                                | The erase failed, as before. The filter was not touched                                                                  | Stays           | Erases again                                                                                   |
| Killed before the marker is written                                         | Nothing was erased                                                                                                       | None            | Opens as before                                                                                |
| Killed at any step from there until the marker is gone, the filter included | Nothing                                                                                                                  | Stays           | Erases again before anything opens, so nothing new is lost, then ends as one of the rows above |
| Killed on the screen that says the filter is left                           | Nothing                                                                                                                  | Already removed | Opens as new, then what the access allows (below)                                              |

"Try again" on that screen clears the store at once, since it finishes the erase just asked for. The database is still closed there, so flust has not taken the filter as wanted. Once flust has opened, a filter still in the store shows as on if its access reads as approved, as one to check if flust cannot tell, and takes the 20 minutes in both cases. If the access reads as denied, it shows as off, and so does one that flust cannot read.

Still open, for a real iPhone: the points of the update on the module, and

- whether the authorization reads as approved after a relaunch without a request, and how long it takes to settle,
- what the authorization reads after a removal in Settings, while flust runs and at the next launch,
- whether flust can read and clear the store while its access is removed, or does not read as approved yet,
- whether the store takes a filter while the access was removed and still reads as approved. Apple does not document it. flust would then say that the filter is on until the status follows,
- whether the status of an accepted request can settle after the answer,
- whether Apple's filter stops at once when the access is removed, and starts again when it is given back,
- the names of the list and of the switches in Settings, in French and in English, on the iOS of the day,
- which apps the filter covers besides Safari,
- whether the system's dialog shows after the sheet, and what each error of Apple looks like.

## Update, 2026-12-23: what a simulator shows

The Maestro flows run the production Release build, signed to run locally with the Family Controls entitlement, on an iPhone 17 Pro simulator of iOS 26.5 ([0031](0031-end-to-end-tests.md#update-2026-12-23-the-flows-on-ios-in-ci)). The earlier try had neither the entitlement in an app nor a request. This time:

- Apple's dialog shows after flust's sheet is gone. "Continue" opens a second one, "Allow Access to Screen Time", which asks for Face ID, then a third that says that flust is approved. No Apple Account was needed.
- "Don't Allow" in either of the first two reads as a request that was closed: flust shows no message, and the filter is off.
- Once approved, the store takes the policy and gives it back at once, equal to the one written, so turning on does not fail with `not-applied`.
- After a relaunch, without a new request, the access reads as approved and the policy is still there: the settings say "On", not "To check". It was so when the settings were first opened, less than 30 seconds after the start.
- Erasing everything clears the store, and it reads back as empty at once.
- The first dialog of a new simulator took about 20 seconds to come. flust now says that it waits for the answer ([update below](#update-2026-12-24-a-request-that-takes-long)). Whether an iPhone can be that slow is to be seen.
- After the access was given, a new install of flust in the same simulator turned the filter on with no dialog, once. In a later install the dialog came back.

A simulator does not settle what is open for an iPhone. It keeps its own Screen Time, says nothing of an Apple Account or of a removal in Settings, and no site was opened. The list above stays to be checked on an iPhone.

## Update, 2026-12-24: a request that takes long

Until now, flust showed nothing between the tap and Apple's dialog. The switch read as off and could not be used, which looked broken when the dialog took 20 seconds to come.

- When the request has had no answer for one second, flust says "flust asked for access to Screen Time and is waiting for the answer." It goes with the answer, whatever it is. An answer within the second shows nothing more than before.
- flust does not know whether Apple's dialog is on its way or already there. The sentence is true in both cases, gives no duration, and says nothing of the filter, whose state stays as it reads. The request still has no time limit.
- It is the same for every request: the switch, "Turn the filter back on", "Check access", also after a turning off, and the step of the onboarding. A turning off that is confirmed asks for nothing, and each of its calls is given up after 3 seconds, so it does not have this wait.
- The filter holds the request, not the screen that made it. A screen left and opened again before the answer, or another one, shows the sentence too, at once if the second has passed. Until the end, the switch and the buttons that turn the filter on or check the access cannot be used, and no second request is made.
- If it fails once the screen that asked was closed, or covered by another, the next filter screen or onboarding step in front says what to do, with the sentence of any failure, and VoiceOver reads it. Until 25 December 2026, only the state of the filter showed. The same goes for a request to turn the filter off that could not be saved or applied, and on Android for a refused consent and for Strict YouTube, turned on or off.
- One screen says a failure, once. It counts as said, and VoiceOver reads it, after one second in front, with flust open and unlocked. A failure that comes while flust is in the background or under its lock, just before a tap on a reminder opens another screen, is therefore not lost: a screen left within that second says it again. Once said, it goes when that screen is closed or covered, when something of the same kind is asked again, when the request it is about is cancelled or expires, and with an erase or a restore. A failure to turn on also goes for good once the filter reads as on. One that no screen has shown yet waits for the next. It is held in memory only, so another launch does not show it. A dialog that the person closed is still not an error, and "Not now" leaves nothing to say.
- That something stays on is said only while it reads as on. Otherwise Android says only that the filter, or Strict YouTube, could not be turned off, and the iPhone that it cannot confirm that the filter is off. Nothing is added to a state that already says that, or that reads as off.
- In the filter screen, it shows under the switch, so that neither the switch nor the buttons above it move. In the onboarding, it takes the place of the line under the card, and the content scrolls to it: the buttons do not move, and large text cannot push them off the screen. The filter screen does not scroll by itself, which would move the switch and the buttons: with very large text on a small iPhone, the sentence may be below what shows.
- In the onboarding, "Not now" and Back can be used again as soon as the sentence shows, while "Turn on" cannot. Otherwise a person whose request Apple never answers could leave the step only by closing flust, and so could the next journey after an erase, whose request takes the same answer. During the first second, and once the answer has come, both buttons wait. That always ends, in under twenty seconds.
- Back keeps the request: the step says again that flust waits when the person returns, and an approval turns the filter on.
- "Not now" takes the wish back, as the owner decided on 24 December 2026. flust then waits for nothing, and the switch can be used. It cannot cancel Apple's request, so the dialog may still show. The app lock therefore keeps counting the request as a system screen, until Apple answers or flust has been in front for five seconds ([0023](0023-app-lock.md#update-2026-12-24-a-system-screen-that-never-answers)). A yes given there gives flust the access and leaves the filter off. An approval can also come with no dialog, when the access was given before an erase: the filter stays off then too. The person can turn it on later in the settings. If they ask again before Apple has answered, the new wish takes the answer of the request still under way, with no second dialog, and an approval turns the filter on.
- "Not now" turns nothing off. If an erase left a filter in Apple's store, it shows as on once the access reads as approved, and takes the wait.
- It never shows with a message about a failure. One left by an earlier try to turn the filter off is hidden for as long as the request is under way.
- VoiceOver reads it once, after what it is already saying, and not again on a screen opened later. If the dialog is there by then, the sentence may be read over it. Whether that gets in the way is to be heard on an iPhone.
- Android does not have it. flust first calls `VpnService.prepare`, which answers at once, then opens the VPN dialog itself. That comes from reading the code: the time it takes was not measured.

## Update, 2026-12-27: shorter texts

The owner approved one voice for the app, with fewer words. The iPhone wording is now "flust turns on Apple's adult filter and adds up to 45 sites. While it is on, private browsing in Safari is disabled." and the privacy claim "flust sends nothing. Apple's terms apply." What the filter does not cover, and that it can be removed in Settings with no wait, are still said on the filter screen. The notice still shows before each turning on.

## Update, 2026-12-31: fewer words on the screen

The notice now reads "flust turns on Apple's adult filter and adds up to 45 sites. While it is on, you can't use private browsing in Safari." It still shows before each turning on. The filter screen says without a tap what can still get through. That the filter can be removed in Settings with no wait, and the privacy claim, are behind "Learn more".
