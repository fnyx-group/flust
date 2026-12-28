# Filter lists

The domain lists of the content filter. Android compiles them all into the app at build. The iPhone takes 45 names of the AI nudify category, chosen by the rule of [0057](../docs/decisions/0057-ios-content-filter.md#choosing-the-45-domains). The design is in [Content filter](../docs/product/content-filter.md#lists), the rules in [0039](../docs/decisions/0039-filter-lists-and-licenses.md).

## Layout

- `sources/<name>/`: a list taken from another project, unchanged, with its upstream `LICENSE` and a `PROVENANCE` file. Only MIT, Unlicense and CC0 sources are allowed.
- `flust/`: our own lists. `ai-nudify.txt` holds only names that no source covers, so it can stay empty. Each entry is one domain with its source and the day it was checked:

      cloth-off.io    # aegis ai-adult, checked 2026-11-19

- `public-suffixes/`: the list of https://publicsuffix.org, unchanged, with its `LICENSE`, MPL-2.0, and a `PROVENANCE` file. Only the build reads it: nothing of it goes into the app.
- `ios/candidates.txt`: the candidates of the iPhone filter, every name of the AI nudify category without the exceptions, each with its group, the files that bring it, the day it was classified, and what Apple's filter does with it by itself, with the iOS version of that test. A comment says what the group rests on. A line at the top records whether blocking a name also blocks its subdomains:

      subdomains          untested  -
      cloth-off.io        1  aegis/ai-adult  2026-12-19  untested  -   # name: cloth off

| File                                                                                      | Category                                                              |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `sources/shadowwhisperer/list`, `sources/sinfonietta/list`, `sources/4skinskywalker/list` | Adult                                                                 |
| `sources/aegis/ai-adult`, `flust/ai-nudify.txt`                                           | AI nudify                                                             |
| `sources/aegis/vpn`, `flust/bypass.txt`                                                   | Bypass, blocked in strict mode                                        |
| `flust/google-domains.txt`                                                                | Google's search domains, for SafeSearch                               |
| `flust/exceptions.txt`                                                                    | Removed from every blocking category, with every name under them      |
| `flust/exceptions-alone.txt`                                                              | Removed the same way, but not the names under them                    |
| `public-suffixes/list`                                                                    | Not a category: the public suffixes, which the build refuses to block |
| `ios/candidates.txt`                                                                      | Not a category: the groups and tests of the iPhone candidates         |

Nothing else may sit in this folder: the check fails on any other file.

## What is blocked

Sites whose main purpose is adult content are blocked, not general platforms that hold some, as with Reddit and X. A general platform that a source lists goes into `flust/exceptions.txt` with that reason. The same goes for general AI chat and companion apps, such as `character.ai`; AI chat built for sex stays under AI nudify.

## Never

oisd, HaGeZi, Bon-Appetit, StevenBlack and UT1 are never committed, compiled or copied, not even one domain. The check fails when any line of a provenance or a comment names one. Bypass names come from primary sources, such as Chromium's DoH provider list and provider documentation.

## Changing a list

- Add a domain to our own lists with its source and the date, in lowercase ASCII. Internationalized names go in Punycode.
- Remove a domain wrongly blocked by a source by adding it to `flust/exceptions.txt`, with the reason. If other people have their own sites under it, or if some pages under it are adult, add it to `flust/exceptions-alone.txt` instead: the names under it that a source lists stay blocked. The build asks for it when the name is a public suffix, such as `gob.mx`. An exception that takes nothing out fails the tests. The filter also matches a name's parents, so the build fails on an exception under a name that stays blocked. Sources are never edited by hand: their checksum would no longer match.
- Update a source to its latest commit:

      scripts/update-list-source.sh shadowwhisperer

  The script rewrites the files, `LICENSE` and `PROVENANCE`. Read the diff of the license before opening the pull request.

- An update of a source may bring a public suffix, which fails the build, or a common site, which fails the tests against `test/fixtures/common-sites.txt`. Add the exception it needs, or, for a site that is adult, the name to the ones the test expects.
- Update the public suffixes by downloading `https://publicsuffix.org/list/public_suffix_list.dat` over `public-suffixes/list`, then write its commit, from the header of the file, the day and the checksum in `PROVENANCE`.

## The iPhone candidates

`pnpm test` and `scripts/build-lists.ts --ios` fail on a candidate without a line or without a group, on a line that is no longer a candidate, and on sources that are not the files bringing the name. The Android build does not read this file. A change to the AI nudify category, from a source or from `flust/ai-nudify.txt`, an exception included, therefore comes with its change to `ios/candidates.txt`:

- A new candidate gets a line with its group, from 1 to 5 as the file's header says, the files that bring it, the day, and `untested  -`. The group comes from what a source says of the site, from flust's own review, or from the name when the name says what the site does. Otherwise it is 5, with that reason in the comment. The site is not visited to classify it.
- A name that is no longer a candidate loses its line.
- To reclassify, change the group, the day and the comment.
- To record a test on a real iPhone, replace `untested  -` with `blocked` or `allowed` and the iOS version, such as `blocked  26.2`. `blocked` means Apple's filter blocks the name by itself, which leaves it out. The tests are done again for each major version of iOS. The `subdomains` line takes the result of the test of [0057](../docs/decisions/0057-ios-content-filter.md#choosing-the-45-domains): `blocked` once blocking a name has blocked its subdomains, which then leaves out a candidate under another one. The parent then takes its subdomain's place: it sorts at the first place, by group then by name, of its own and of the subdomains it covers.

Then write the 45 names again, and commit the file with the change:

    node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/build-lists.ts --ios modules/flust-filter/ios/FilterDomains.swift

It prints the names left out. A test fails when the committed file differs from what the lists give.

## Checking and building

`pnpm test` checks the layout, the licenses, the provenance and the checksums, and builds the committed lists. To see the sizes and what each source brings:

    node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/build-lists.ts --out /tmp/filter-lists.bin

The filter module's Gradle build runs the same script in every Android build, so the compiled file is never committed. The 45 iPhone names are committed, in `modules/flust-filter/ios/FilterDomains.swift`, so that a change of them shows in review.
