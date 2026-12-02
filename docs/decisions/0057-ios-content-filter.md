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
