# 0039 Filter lists and licenses

## Context

The filter needs large lists of adult domains ([0038](0038-content-filter.md)). The best known lists carry GPL or share-alike licenses, which would bind flust's code or the compiled file, and flust is under MPL-2.0 ([0003](0003-mpl-2-0-license.md)). The lists must also reach the app without a download at runtime ([0006](0006-no-network-access.md)).

## Decision

- Only sources under MIT, the Unlicense or CC0 are used: ShadowWhisperer, Sinfonietta, 4skinSkywalker and the ai-adult and VPN categories of aegis. Each sits in `lists/sources/<name>/` with its upstream license text and a `PROVENANCE` file: URL, commit, date, license, and the SHA-256 of each file.
- flust's own lists sit in `lists/flust/`: AI nudify sites, encrypted DNS provider names, Google's search domains and exceptions. The AI companions list of lot 1 is gone ([0038](0038-content-filter.md)), its domains now exceptions. Every entry names its source and the day it was checked.
- oisd, HaGeZi, Bon-Appetit, StevenBlack and UT1 are never committed, compiled or copied.
- `scripts/build-lists.ts` checks the layout, the licenses and the checksums, fails on copyleft terms, on any provenance line or comment naming an excluded list and on an exception under a name that stays blocked, then normalizes the domains to lowercase Punycode, removes the exceptions and writes one file: the first 8 bytes of each domain's SHA-256 and a byte of categories, sorted. The domains are not readable in the app. Since 19 December 2026 this holds on Android: on the iPhone, the 45 names of the filter are readable in the app, as [0057](0057-ios-content-filter.md#storage-and-cryptography) decides, since Apple's API takes names.
- The filter module's Gradle build runs it in the builds that ship the filter, so the compiled file is never committed. `pnpm test` runs the check and builds the committed lists on every pull request.
- `scripts/update-list-source.sh` updates a source to its latest commit, and the change is reviewed like code.

## Consequences

- Lists change only with app updates.
- About 304,000 domains, 2.7 MB compiled. Two sources do not document where their domains come from; they stay for their coverage and explicit license.
- Two different domains sharing an 8-byte prefix would mix their categories. The build fails on such a collision.
- A domain copied by hand from an excluded list without naming it cannot be detected. Review of `lists/` changes covers it.
- The license texts of every source, MIT, Unlicense and CC0, are shown on a Licenses screen in About from lot 2, on the platforms that ship the lists. A copy in `src/features/settings/list-licenses.ts` is tested against each `LICENSE`. Its URLs are text to read, which the source scan of [0030](0030-production-android-permissions.md) allows in that file.
- Before the store release, the Licenses screen also covers the JavaScript and native dependencies shipped in the APK ([0043](0043-third-party-licenses.md)).

## Update, 2026-12-28: ordinary sites that the sources list

An audit found ordinary sites among the sources, 4skinSkywalker above all: every site of the Mexican government through `gob.mx`, newspapers, universities, software, and services that the links of other sites go through.

- 88 exceptions take out names that are plainly not adult, each with its reason. A name that is not plain stays blocked until it is decided: this filter would rather block too much than open an adult site.
- `lists/flust/exceptions-alone.txt` holds the names taken out alone. An exception opens every name under it, which is wrong for a name under which other people have their sites, or that has adult pages under it: `cfcd.duckdns.org` stays blocked, and `duckdns.org` does not.
- The build fails on a public suffix that stays blocked, and on one in `exceptions.txt`. It reads them from the Public Suffix List, committed in `lists/public-suffixes` under MPL-2.0, the license of flust. That list is no source of names: nothing of it is compiled into the app, so it needs no place on the Licenses screen, and the rule of MIT, the Unlicense or CC0 for the sources does not change. `sex.hu`, `sex.pl` and `szex.hu` stay blocked. The wildcards of its private part are not read, since they stand for single rented machines.
- A test fails when the lists block a common site. The sites are the official websites, in Wikidata, of the 8,818 names whose subjects at least 60 Wikimedia projects cover, people left out. Wikidata is under CC0. The rankings of visited sites that we looked at do not fit: Majestic is under CC BY, Chrome's is under CC BY-SA, Cloudflare's allows no commercial use, and Tranco mixes such sources. One of them, Tranco, was read to review the names, and nothing of it is committed.
