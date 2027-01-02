# Documentation

## Product

- [Vision](product/vision.md): purpose, principles and non-goals.
- [Features](product/features.md): features by version.
- [Ranks](product/ranks.md): circles, ranks, emblems and unlock rules.
- [Relapse](product/relapse.md): how the app responds to a lapse.
- [Scenarios](product/scenarios.md): edge cases and expected behavior.
- [Content filter](product/content-filter.md): the V0.2 filter on Android and iPhone, its lists, limits, delivery and test plan.

## Design

- [Design system](design/design-system.md): colors, typography, layout, navigation and screens.

## Architecture

- [Overview](architecture/overview.md): routing, source layout, native modules, local storage.

## Security

- [Threat model](security/threat-model.md): sensitive data, threats and mitigations.

## Decisions

- [0001 Local-first](decisions/0001-local-first.md): all user data stays on the device, encrypted.
- [0002 Expo and pnpm](decisions/0002-expo-pnpm.md): framework and package manager.
- [0003 MPL-2.0 license](decisions/0003-mpl-2-0-license.md): file-level copyleft license.
- [0004 Relapse model](decisions/0004-relapse-model.md): a streak that restarts, total clean days that are kept.
- [0005 Rank system](decisions/0005-rank-system.md): ranks based on total clean days.
- [0006 No network access](decisions/0006-no-network-access.md): no network calls, no remote crash reporting.
- [0007 Typography](decisions/0007-typography.md): Manrope and Barlow Condensed. Superseded by 0065.
- [0008 Internationalization](decisions/0008-internationalization.md): French, English, Spanish and German, all strings externalized.
- [0009 Source layers](decisions/0009-source-layers.md): domain, data, features, ui and app, enforced by lint.
- [0010 Domain errors as results](decisions/0010-domain-errors-as-results.md): expected failures are returned, not thrown.
- [0011 Encrypted SQLite storage](decisions/0011-encrypted-sqlite-storage.md): SQLCipher, a device-only key, startup outcomes and migration backups.
- [0012 Onboarding flow](decisions/0012-onboarding-flow.md): a journey decides the first screen, a resumable draft, answers saved in one transaction.
- [0013 Local time to UTC](decisions/0013-local-time-to-utc.md): one tested conversion, with a fixed rule for daylight saving changes.
- [0014 Minute clock](decisions/0014-minute-clock.md): time-driven screens recompute from timestamps on a shared tick aligned to the streak.
- [0015 Rank unlock announcement](decisions/0015-rank-unlock-announcement.md): unlocks are checked on Home's clock and stored when their screen opens, so each rank is announced once.
- [0016 Lapse records and urge events](decisions/0016-lapse-records-and-urge-events.md): lapses stored and undone by id, with their details and plan change; each emergency visit recorded.
- [0017 Emergency elapsed clock](decisions/0017-emergency-elapsed-clock.md): the countdown and the breathing follow a monotonic elapsed time, not the wall clock.
- [0018 Daily check-in](decisions/0018-daily-check-in.md): one check-in per stored local day, editable until midnight, and the low mood rule.
- [0019 Journal notes](decisions/0019-journal-notes.md): notes keep their stored local day and UTC offset, grouped by week and month, an excerpt-only list.
- [0020 Editable reasons and plans](decisions/0020-editable-reasons-and-plans.md): rows edited by id, limits and at least one plan, an undo that only restores the row the lapse wrote.
- [0021 Local notifications](decisions/0021-local-notifications.md): expo-notifications on iOS without push, a local Kotlin module on Android, no Firebase.
- [0022 Reminder schedule](decisions/0022-reminder-schedule.md): a week planned ahead, spacing that thins out, a cap per day, one return message, then silence.
- [0023 App lock](decisions/0023-app-lock.md): device authentication as a UI gate, a cover in the background, held links, a pause without a screen lock.
- [0024 Lock wait](decisions/0024-lock-wait.md): a growing wait between attempts, on a clock that counts sleep and ignores the date, resumed after a restart.
- [0025 Screen privacy](decisions/0025-screen-privacy.md): screenshots and app switcher previews blocked in production, allowed in development.
- [0026 Android splash symbol](decisions/0026-android-splash-symbol.md): the symbol alone, on violet, sized for the Android 12 splash mask.
- [0027 Offline help resources](decisions/0027-offline-help-resources.md): a bundled list by device region, official sources checked every year, calls through the phone app.
- [0028 Error boundaries and safe mode](decisions/0028-error-boundaries-and-safe-mode.md): a boundary per route and at the root, a launch counter, safe mode outside the lock.
- [0029 Local error log](decisions/0029-local-error-log.md): no messages, 50 entries, AES-GCM with its own key, shown in full before the share sheet.
- [0030 Production Android permissions](decisions/0030-production-android-permissions.md): network and storage permissions blocked in production only, checked in the source and in the release build.
- [0031 End-to-end tests](decisions/0031-end-to-end-tests.md): Maestro flows on the production builds, on a local Android emulator before each release, and on an iPhone simulator in CI, by hand.
- [0032 Accessibility pass](decisions/0032-accessibility-pass.md): a muted color for dimmed text, contrast tests, 44 point calendar days, fades with Reduce Motion, layouts that change with large text and documented caps.
- [0033 Network access of the Android filter](decisions/0033-android-filter-network-access.md): from V0.2, `INTERNET` for the DNS filter only, network code in its module alone, Quad9 over DNS over TLS, with fallbacks since 0045 and 0051, no query logged by flust, an audit before release.
- [0034 Visual refresh](decisions/0034-visual-refresh.md): a color per circle and per meaning, red only for destructive actions and emergency numbers, no separators in text, French times as "21 h".
- [0035 No URL scheme in production](decisions/0035-no-url-scheme-in-production.md): no scheme or URL type in production builds, a release check that fails on one, incoming links sent home or ignored.
- [0036 Keyboard learning](decisions/0036-keyboard-learning.md): Android text fields ask the keyboard not to learn their content; iOS has no such API.
- [0037 Native builds and supply chain checks in CI](decisions/0037-ci-native-builds.md): production Android and iOS builds checked in CI, run by hand, secret scanning, dependency audit and review, CodeQL.
- [0038 Content filter](decisions/0038-content-filter.md): a DNS-only local VPN on Android, Screen Time on iOS, two controls only, a fixed decision order, strict mode and SafeSearch, a 20 minute delay to weaken it.
- [0039 Filter lists and licenses](decisions/0039-filter-lists-and-licenses.md): MIT, Unlicense and CC0 sources with their provenance, excluded lists checked, hashed lists compiled at build.
- [0040 Filter delay](decisions/0040-filter-delay.md): 20 minutes to weaken the filter, then a confirmation that expires after 10, on the elapsed clock, with the boot count on Android.
- [0041 Network permissions of the filter in production](decisions/0041-filter-network-permissions.md): `INTERNET` and `ACCESS_NETWORK_STATE` for the filter only, a release check that requires the filter.
- [0042 Filter onboarding step and disclosure](decisions/0042-filter-onboarding-and-disclosure.md): an Android-only step before the start point, Google Play's disclosure before every VPN consent.
- [0043 Third-party licenses](decisions/0043-third-party-licenses.md): notices generated from what the release build ships, committed, with an allowlist checked in CI.
- [0044 Development modules out of production](decisions/0044-production-modules.md): the development client and the DOM web view are not linked into production builds.
- [0045 Resolver chain of the Android filter](decisions/0045-resolver-chain.md): Quad9, then Cloudflare, then DNS4EU over DNS over TLS, probed in the background, never plain DNS. Superseded by 0051.
- [0046 Android App Bundle and upload key](decisions/0046-android-bundle-and-upload-key.md): the Play bundle built and signed locally with an upload key kept outside the repository, and checked for what Google Play refuses.
- [0047 Foreground service and restart jobs of the Android filter](decisions/0047-filter-foreground-service.md): the VPN service in the foreground with a silent notification that flust never asks permission for, and restart jobs after a kill.
- [0048 Router of each root](decisions/0048-router-per-root.md): navigation through `useRouter()` only, since the global router breaks when Android recreates the activity.
- [0049 Filter restart after a crash, always-on status and unused app pause](decisions/0049-filter-restart-after-crash.md): a crash handler that schedules the restart job, the always-on state with a pointer to the gear, and a row to turn off the pause of unused apps.
- [0050 Layout at every text and display size](decisions/0050-layout-matrix.md): home pins only the urge button when its pinned block grows past 30 % of the window, and a Maestro matrix of font scales and display sizes checks each screen's hierarchy for clipped and overlapping content.
- [0051 DNS.SB in the resolver chain](decisions/0051-resolver-chain-dns-sb.md): Quad9, then DNS.SB, then Cloudflare, DNS4EU removed, the rest of the chain unchanged.
- [0052 Android build on pull requests](decisions/0052-android-build-on-pull-requests.md): the Android release build runs on every pull request that touches native code, the lists, the notices or the dependencies; iOS stays manual.
- [0053 Video journal encryption](decisions/0053-video-journal-encryption.md): AES-256-GCM in chunks, one key per video in the database, a recorder that never writes clear video, Android first, and the limits of a video. The journal is kept as an idea and its code was removed. The erase marker, which stays.
- [0054 Encrypted backup and restore](decisions/0054-encrypted-backup.md): a passphrase, Argon2id from the OpenSSL of the Android build, AES-256-GCM, and a restore that checks the whole file first.
- [0055 Readable export](decisions/0055-readable-export.md): a clear copy that the person asks for, after a warning, in a folder they choose.
- [0056 OpenSSL 3.5 LTS before 1.0](decisions/0056-openssl-3-5-lts.md): the OpenSSL that SQLCipher uses on Android moves to a supported version, through expo-sqlite or a build of our own.
- [0057 iOS content filter](decisions/0057-ios-content-filter.md): Apple's adult filter and 45 domains chosen by a fixed rule, no extension, two identifiers with Family Controls, no removal block in 1.0, no cryptography of our own.
- [0058 OpenSSL built from source](decisions/0058-openssl-build.md): the recipe and hashes in Git, the package built on demand, a weekly check of new releases, and EAS for iOS only.
- [0059 Statistics](decisions/0059-statistics.md): computed on the device from lapses, visits to the emergency screen and check-ins, never from the journal, the week strip's rule for the calendar, and nothing shown below three events.
- [0060 Discreet mode](decisions/0060-discreet-mode.md): two launcher aliases on Android and an alternate icon on iOS, the phone as the only record of the choice, kept by erasing, and what stays visible said on the screen.
- [0061 Yearly seals](decisions/0061-yearly-seals.md): one more year of Ocean for every 365 total clean days, a bar of the current year, the highest year announced kept like a rank, and an unlock screen of its own.
- [0062 Argon2id on iOS](decisions/0062-ios-argon2id.md): the reference C code of the Password Hashing Competition, copied at a pinned commit with the hash of each file, built on one thread, and checked in CI against the four vectors that Android checks on a device.
- [0063 Swift unit tests on an iOS simulator](decisions/0063-ios-unit-tests.md): XCTest tests in a CocoaPods test spec of each pod, declared only for their run, on a simulator in a job next to the iOS build on the same manual dispatch, and checked out of the app that ships.
- [0064 Light and dark themes](decisions/0064-light-and-dark-themes.md): the redesign "Ondes", two palettes with the same roles, the dark theme by default, a white ground and neutral greys in the light one, the choice in the encrypted settings only, and the shades corrected for contrast.
- [0065 Typography of the redesign](decisions/0065-ondes-typography.md): Inter Tight alone, with weight, size and space for the hierarchy, and titles that grow until their longest word fills the line.
- [0066 Icons and controls of the redesign](decisions/0066-lucide-icons.md): the icons of Lucide, imported one by one in a single file with one stroke, only where they help to act or to find, and the shapes of the mock-ups for buttons, rows, chips and fields.
- [0067 Line drawings of the redesign](decisions/0067-line-drawings.md): emblems, breathing flower and wave computed as one path each, moved as still images by the native driver, on the few screens where they mean something, the new names of the ranks, and the screens that keep one theme.
- [0068 The screen stays on while breathing](decisions/0068-screen-on-while-breathing.md): `expo-keep-awake` while the breathing guide is seen, for 20 minutes at most, without a permission, and the phone's own sleep everywhere else.
- [0069 DNS over HTTPS where port 853 is blocked](decisions/0069-filter-through-https.md): the same three resolvers over HTTP/2 on port 443, once DNS over TLS has failed on the network, from Android 10, with a small client of flust's own.
- [0070 Lines that move](decisions/0070-lines-that-move.md): the waves drawn again 30 times a second on the UI thread with Reanimated, at two pixels per point to keep them cheap, a wave of home that rests after 60 seconds, a breathing flower with full petals made of two still images, a calm screen after "J'ai tenu", and the four veils of silk that took the place of the lines of the waves, which flickered, and that part where they are tapped.
- [0071 Blocking apps on the iPhone](decisions/0071-block-apps-on-iphone.md): apps, categories and sites chosen in Apple's picker, blocked at once in a store of their own, unblocked after the filter's wait, and kept nowhere else.
- [0072 A reminder suggested from the statistics](decisions/0072-reminder-suggestion.md): one reminder before the weekday or the hours where lapses and urges come most often, from four weeks of eight and half of everything, asked once on the statistics screen, never right after a lapse.
- [0073 The urge screen from the icon](decisions/0073-urge-from-the-icon.md): one neutral action on a long press, in a few lines of flust's own native code, that no other app can imitate, behind the lock and with the icon of the discreet mode.
- [0074 More ways through an urge](decisions/0074-more-ways-through-an-urge.md): three breathing rhythms chosen on the urge screen and kept with the settings, whose seconds are flust's own choice, and three exercises inside that screen, a puzzle, a wave to ride and the five senses, of which nothing is stored. The breathing, the puzzle and the senses also open from "Parcours", outside of an urge and without a trace.
- [0075 A trusted person](decisions/0075-trusted-person.md): one name and number, typed by the person and kept encrypted, reached from the help or the urge screen by a message or a call that they send themselves, never shown under the lock, and how the links carry the text on each system.
- [0076 Short texts to read](decisions/0076-short-texts.md): four short texts from "Parcours", what the studies say and their limits, the sources, nothing recorded, and the reading by a professional before the first release.
- [0077 Keeping apps from being deleted on the iPhone](decisions/0077-keep-apps-on-iphone.md): a switch of its own beside the filter's, off at first, for every app, turned off after the filter's wait, never on Android.

## Development

- [Setup](development/setup.md): local environment, first run and development builds.
- [Conventions](development/conventions.md): code style, layers, lint rules, commits, branches, pull requests.
- [Testing](development/testing.md): what to test, where, and how.
- [Release](development/release.md): the checks before each store release, the encryption export, the upload key, the Android bundle and its field APK, and a local production build.
- [Manual checklist](development/manual-checklist.md): the device checks before each release that tests cannot cover.

## Release

- [Google Play VpnService declaration](release/google-play-vpn-declaration.md): the proposed category, the disclosure, the Data safety answers and the scripts of the two videos.
