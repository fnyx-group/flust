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
- Nothing blocks the removal of flust in 1.0. Apple's setting covers every app on the phone, and individual authorization does not guarantee it.
- Turning the filter off in flust follows the delay of [0040](0040-filter-delay.md). On iOS that delay still trusts the date after a restart of flust. Lot 3 fixes it before the filter ships, with no new identifier.

### Identifiers

| Target  | Identifier                | Entitlement                           | App Group | Minimum iOS | Family Controls (Distribution) |
| ------- | ------------------------- | ------------------------------------- | --------- | ----------- | ------------------------------ |
| App     | `org.fnyxgroup.flust`     | `com.apple.developer.family-controls` | None      | 16.4        | Requested                      |
| Dev app | `org.fnyxgroup.flust.dev` | `com.apple.developer.family-controls` | None      | 16.4        | Requested                      |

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
- Blocking apps: Apple allows up to 50, but flust has no list of apps to block.

## Consequences

- The iPhone blocks what Apple's filter blocks, plus 45 names. It forces no SafeSearch, and at least 8 of today's AI names are left out unless Apple's filter already blocks them.
- The filter can be removed in Settings with no wait, and flust only sees it when it opens.
- An extension added later needs its own identifier and its own request to Apple.
- EAS turns off a capability that the project does not declare. Once Apple enables Family Controls, no iOS EAS build may run until `app.json` has the entitlement ([Release](../development/release.md#iphone-entitlement)).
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

The Swift module of lot 3 is in place, before the wait and the screens that use it. Nothing in the app asks for the authorization or turns the filter on yet, and the iPhone shows nothing new. Apple has not granted the entitlement.

- `ScreenTimeFilter.swift` holds the rules and `SystemScreenTime.swift` the calls to Apple, behind two small protocols, so that the rules are tested on a simulator ([0063](0063-ios-unit-tests.md)). `FlustFilterModule.swift` gives JavaScript four functions: read the state, ask for the authorization, turn on, turn off. Creating the module reads nothing from Screen Time.
- The state is the authorization (`not-determined`, `denied`, `approved` or `unknown`) and what the store holds: `none`, `current` for Apple's adult filter with exactly the names of this version, or `other`, such as the names of an earlier version.
- Turning on refuses more than 45 names or none, and refuses without the authorization, which it never asks for itself. It then reads the store again and fails when the policy is not there, since Apple's setter reports no error. It then takes back what it wrote: the store is cleared, or gets back the policy it held before, since clearing that one would turn a filter off without its wait. It reads that policy back too, and says `not-restored` when it differs, or `not-cleared` when the store could not be cleared. A filter turned off while it is being turned on stays off.
- Apple's errors become `canceled`, `no-passcode`, `no-account`, `offline`, `restricted`, `conflict` and `unavailable`. Anything Apple does not document for a request is `unavailable`. flust's own are `not-authorized`, `bad-domains`, `not-applied`, `not-cleared`, `not-restored` and `interrupted`. No code or message names a site, and the module logs nothing.
- Turning off clears the whole store, whatever the authorization, then reads it again. Erasing everything calls it on iOS once the database, its key and the reminders are gone, before the error log and the erase marker. A store that still holds a policy makes the erase fail, like any other step, and the next launch finishes it ([0053](0053-video-journal-encryption.md)). An erase that could not delete the data leaves the filter on.
- When the data cannot be read, "Tout effacer" on that screen also clears the store, after the data and within the 3 seconds of an erase step. It writes no marker and keeps the error log ([0029](0029-local-error-log.md)). When the store cannot be cleared, flust says that storage is unavailable and offers to try again.
- What this leaves to the step of the screens:
  - A filter can be there and not wanted by the database, and the launch check must handle it. It happens after that failure, and after an erase of unreadable data that only partly succeeded or was cut short: trying again, or the next launch, then opens flust as new without clearing the store.
  - It also happens after the restore of a backup, which leaves the store as it is and does not hold the filter's state ([0054](0054-encrypted-backup.md)). The filter must not be cleared then without its wait, or a restore would be a way around it.
  - After any failure to turn on, a policy may still be active, such as one that flust put back and cannot read. The screens must read the state then, and never take the failure for a filter that is off.
  - Each call must be awaited before the next one.
- `ios.entitlements` in `app.json` has `com.apple.developer.family-controls` for both identifiers. What it means for EAS before Apple grants it is in [Release](../development/release.md#iphone-entitlement).
- `scripts/check-ios-release.sh` also reads the prebuilt project. It fails when a configuration of the app is not signed with exactly this entitlement, on a target other than the app, and on a built app that holds an extension.

Two points of Apple's documentation, read on 22 December 2026, do not fit this record. They are open until the screens are built:

- The launch check reads the authorization. Apple says that "the initial value is always `notDetermined`", and that "the system sets this property only after a call to `requestAuthorization(for:)` succeeds", until the app exits ([authorizationStatus](https://developer.apple.com/documentation/familycontrols/authorizationcenter/authorizationstatus)). Read as written, a launch cannot tell an authorization that still holds from one that was removed without calling it again. On Apple's forums, two developers report that a removal in Settings does not change the status while the app runs, and one of them that it reads `notDetermined` after a relaunch ([747915](https://developer.apple.com/forums/thread/747915)). Another says that it changes only after a wait or a restart ([746701](https://developer.apple.com/forums/thread/746701)). flust has not checked these reports.
- flust asks only after a tap. Apple says to call `requestAuthorization(for:)` "when your app first launches", and that it no longer asks an individual who has already authorized the app ([requestAuthorization](<https://developer.apple.com/documentation/familycontrols/authorizationcenter/requestauthorization(for:)>)).

On the iOS 26.5 simulator, tried once on 22 December 2026 in a test bundle without the entitlement or the authorization, the status read `notDetermined`, a policy written to the store read back as nothing, clearing the store worked, and no error or crash came. That says nothing of an authorized iPhone.

Also open, for a real iPhone:

- Whether the names written read back from the app. Apple says of a domain's name that, outside an extension that dresses shields, "the value is `nil`" ([domain](https://developer.apple.com/documentation/managedsettings/webdomain/domain)). The module therefore also compares the domains as Apple's own values. If the store gives back neither the names nor equal values, turning on always fails with `not-applied`, and the check has to change before the screens.
- Whether the store reads back at once what was just written or cleared.
- What the store still holds, and whether flust can still clear it, once the authorization is removed in Settings.

The last point has a cost that the owner weighs before the screens are built. If the store kept a policy that flust can no longer clear, erasing everything would never finish. flust would then open nothing but the failure screen and safe mode, at every launch, until it is removed and installed again.

## Update, 2026-12-22: the wait without the date

The delay of [0040](0040-filter-delay.md) no longer trusts the date on iOS after a restart of flust, which lot 3 had to fix before the filter ships. It counts on the phone's elapsed clock alone, with no new identifier and no new native code. The date can only end a request sooner, never the wait ([update of 0040](0040-filter-delay.md#update-2026-12-22-the-wait-on-ios-without-the-date)). The iPhone still offers no filter.
