# Testing

## Tooling

Jest with the `jest-expo` preset, configured in `jest.config.js`. Run the suite with:

    pnpm test
    pnpm test:coverage   # with coverage thresholds, as in CI

CI runs it with coverage right after the typecheck. Worklets run on the JavaScript thread in the tests, with the files that `test/worklets-resolver.js` picks. Network access fails any test, and `src/domain/` and `src/data/` have coverage thresholds: see [Conventions](conventions.md#tests).

## CI

Three workflows run on pull requests and on `main`, and two more every week. Each job has a timeout and only the permissions it needs.

- `ci.yml`:
  - `checks`: typecheck, tests with coverage, lint, knip, format check, `pnpm check:docs` (internal links, the index of the decisions and forbidden characters, [Conventions](conventions.md#text)), the Argon2id vectors of the iPhone backup, built with the runner's C compiler (`scripts/argon2-ios-check.sh`, see [Network](#network)), and commitlint.
  - `kotlin`: ktlint on the Kotlin sources, the Kotlin JVM tests (see [Network](#network)), and the tests of the Gradle scripts that pick the release signing key and replace OpenSSL.
  - `secrets`: gitleaks on the commits of the pull request, or on the full history on `main`.
  - `shellcheck`: `scripts/*.sh`, with the release pinned in the workflow ([Setup](setup.md#what-you-need)).
  - `audit`: `pnpm audit --prod --audit-level moderate`.
  - `dependency-review`: the dependencies a pull request adds, failing on a moderate or worse advisory.
- `codeql.yml`: `codeql (javascript-typescript)`, `codeql (actions)` and `codeql (java-kotlin)`, also weekly. CodeQL reads Kotlin only from a build, so `java-kotlin` compiles the main sources of the five jvm-test projects of `modules/`: the Kotlin that needs the Android SDK, such as the VPN service, the notifications and the Expo modules' glue, is not analyzed.
- `native.yml`, its Android build on every pull request that touches native code, the lists, the notices or the dependencies, and both builds by hand on the release commit ([Release](release.md#native-builds), [0052](../decisions/0052-android-build-on-pull-requests.md)). Its steps are the composite actions of `.github/actions/`:
  - `android-release`, for `android` or `both`: a production release APK and bundle, for the four ABIs and signed with the template's debug key, both checked with `scripts/check-android-release.sh`. It builds OpenSSL first, without a cache. The bundle's check builds its universal APK, checks it the same way, and checks the third-party notices against it ([0043](../decisions/0043-third-party-licenses.md), [0046](../decisions/0046-android-bundle-and-upload-key.md)).
  - `ios-build`, for `ios` or `both`: first the Swift of the backup format against its vectors, built and run on the Mac itself (`scripts/backup-ios-check.sh`, see [Network](#network)), then a production Release build for the simulator, without signing. `scripts/check-ios-pods.sh` checks its `Podfile.lock` for the development modules ([0044](../decisions/0044-production-modules.md)), `scripts/check-ios-release.sh` checks the built app and the entitlements of the prebuilt project ([0057](../decisions/0057-ios-content-filter.md)), and `scripts/update-ios-licenses.sh --check` checks the iOS third-party notices against its pods and the source map of its bundle, then the job uploads what the build ships as the `ios-licenses` artifact ([0043](../decisions/0043-third-party-licenses.md#update-2026-12-17-the-iphone)). It is the only place the Swift code of `modules/` compiles for the app before an EAS build.
  - `ios-test`, for `ios` or `both`, next to `ios-build`: the Swift unit tests of flust's pods on an iOS simulator, with `scripts/ios-unit-tests.sh` (see [Swift on iOS](#swift-on-ios), [0063](../decisions/0063-ios-unit-tests.md)). It uploads the logs of `xcodebuild` as the `ios-test-logs` artifact when it fails.
  - `ios-e2e`, for `ios` or `both`, next to them: the Maestro flows on an iPhone simulator, on a production Release build of its own, with `scripts/e2e-ios.sh` (see [On iOS](#on-ios), [0031](../decisions/0031-end-to-end-tests.md#update-2026-12-23-the-flows-on-ios-in-ci)). It uploads the logs, screenshots and screen hierarchies of a run that fails as the `ios-e2e-logs` artifact, kept 3 days: they hold the flows' test data only.
- `openssl.yml`, every week: fails when OpenSSL 3.5 has a newer release than the pinned one, or when its replacement must be chosen ([0058](../decisions/0058-openssl-build.md)).
- `argon2.yml`, every week: fails when the reference Argon2 code copied for iOS has moved upstream, or has a security advisory on GitHub or a vulnerability on OSV not read yet ([0062](../decisions/0062-ios-argon2id.md), [Release](release.md#argon2id-on-ios)).

## Network

flust makes no network calls, except the DNS lookups of the Android content filter ([0006](../decisions/0006-no-network-access.md)), checked three ways:

- `test/setup.ts` makes `fetch`, `XMLHttpRequest`, `WebSocket` and `EventSource` throw in every test, and fails the test even if the error is caught.
- `test/no-network-apis.test.ts` fails if any source file references them: TypeScript and JavaScript are parsed, so comments and longer names such as `prefetch` do not count. It also fails on a URL in the app's code outside the links handed to other apps. Kotlin, Swift and C sources are searched for the platform network APIs, and C for the sockets, name lookups, TLS and HTTP of libc and OpenSSL. Java, Objective-C (`.m`, `.mm`) or C++ sources fail the test, since they are not searched, and a header `.h` is read as C. Only the test setup is excluded. The Android content filter is the one exception ([0033](../decisions/0033-android-filter-network-access.md)): each of its files may use only the APIs its part needs, sockets are opened in `ResolverTransport.kt` alone, and the resolver endpoints are built in `Resolvers.kt` alone.
- `app.config.test.ts` checks that production builds block the unused permissions but not those of the filter, that every Android build ships the filter with its lists, and that `scripts/check-android-release.sh` blocks and expects the same permissions as `app.config.ts` ([0030](../decisions/0030-production-android-permissions.md)). The script itself runs on the built APK or bundle: see [Release](release.md). `scripts/check-android-release.test.ts` runs a copy of it, in a repository of its own with its own `app.json`, on small APKs and bundles, with `aapt2`, `zipalign`, `llvm-readelf`, bundletool, `keytool` and the licenses check replaced by scripts. The copy pins the fake bundletool jar, and some copies replace the upload certificate, which the script itself never takes from outside. It covers the rule that pairs the filter's VPN service with `INTERNET` and refuses any other VPN service, what Google Play refuses: the version, the target API level, 16 KB alignment, the bundle's ABIs and its signer, and the missing tools that stop the check. `scripts/build-android-bundle.test.ts` runs the build script with pnpm, Gradle, bundletool and the check replaced by scripts: what an upload build refuses, how the upload key reaches Gradle, the archive and the cleanup after a failure. `scripts/build-openssl.test.ts` builds a fake source signed with temporary keys: a wrong hash or signature is refused, and two builds give the same bytes. `zip`, `unzip`, `make` and `gpg` must be installed.

These checks cover flust's own code, against mistakes rather than deliberate evasion. Dependencies are not scanned.

The release builds themselves are checked by a manual run of `native.yml`: see [CI](#ci).

The Kotlin tests of `modules/flust-reminders`, `modules/flust-filter`, `modules/flust-video`, `modules/flust-backup` and `modules/flust-privacy` run in their own CI job, on the JVM without the Android SDK, with the tests of `plugins/android-upload-signing.gradle`, and of `plugins/android-openssl.gradle`, which need no Android Gradle plugin:

    gradle --project-dir modules/flust-reminders/jvm-test test
    gradle --project-dir modules/flust-filter/jvm-test test
    gradle --project-dir modules/flust-video/jvm-test test
    gradle --project-dir modules/flust-backup/jvm-test test
    gradle --project-dir modules/flust-privacy/jvm-test test
    gradle --project-dir plugins/jvm-test test
    gradle --project-dir patches/jvm-test test

The last one tests what flust adds to expo-secure-store, read from `node_modules`, against stand-ins for the Keystore of Android 7 to 11 and of Android 12 and later: the key lookup ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-25-a-keystore-error-never-loses-the-key)), the replacement of a key that fails once nothing is stored ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-25-a-broken-key-is-replaced-once-nothing-is-stored)), and a file of the items that cannot be read or written ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-25-a-file-of-keys-that-cannot-be-read)), with real files and a stand-in for the list that Android keeps of them. It does not compile when the patch is not applied. The rest of the patched module needs Android, and no test runs it: the reads that delete nothing, the item that another key encrypted, the key that the Keystore calls invalidated on a read, the write that calls the replacement, and the calls that check the file. `scripts/secure-store-patch.test.ts` only checks their source. The [manual checklist](manual-checklist.md#keystore-key-gone) runs the first two on a device, and [the last one](manual-checklist.md#file-of-keys-that-cannot-be-read). Nothing runs the third and the fourth with a key that fails. The tests of the modules also run in the Android project, with `./gradlew :flust-reminders:testDebugUnitTest` from `android/`. The filter's tests cover packets, DNS messages, the lists, the decision order and DNS over TLS against a local server, with certificates made by `keytool` at run time. `ParserFuzzTest` feeds `Packets.parse`, `Dns.parseQuery` and `TcpDnsResponder` random input, from fixed seeds: valid packets and queries cut short, with a length or count made inconsistent or bytes overwritten, plain random bytes, and random TCP segments and answers in any order. None may throw, and every segment the responder sends must read back. A failure gives the seed, the iteration and the input in hexadecimal. The tests read the compiled fixture `test/fixtures/filter-lists.bin`, which a Jest test builds from `test/fixtures/filter-lists/` and compares. The wall time cases in `test/fixtures/local-to-utc.tsv` are shared with the JS tests of `localToUtc`.

The tests of `modules/flust-video` cover the erase marker, the only thing it holds.

The backup tests cover the same changes to a backup file, a wrong passphrase, a passphrase typed with combining accents, a file without the signature, unknown versions and lengths that no backup has, which must be refused before any derivation. On the JVM, a fake replaces OpenSSL's Argon2id. The vectors in `test/fixtures/backup-format.tsv` were computed with Node's crypto, and the iOS code must pass them too. The derivation itself runs on a device, without the app:

    scripts/argon2-check.sh

It builds a small program with the NDK, against the `libcrypto.so` of `.openssl/`, pushes it to `/data/local/tmp` and runs it, then removes it. It checks the Argon2id vectors of RFC 9106, the one without a password, and both keys of the backup vectors, the second from the NFC bytes of its passphrase, then times five derivations of a backup key. With more than one device, `ANDROID_SERIAL` names the one to use.

On iOS, the same program is built against the reference Argon2 code copied into `modules/flust-backup/ios/argon2/` and flust's function around it, with the C compiler of the machine, and run there. The `checks` job runs it on Linux; it runs on macOS too ([0062](../decisions/0062-ios-argon2id.md)):

    scripts/argon2-ios-check.sh

`scripts/argon2.test.ts` fails when a file of the copy differs from its pinned SHA-256, is missing or is not on the list, and when the declaration of `flust_argon2id` differs between the iOS and Android headers.

The Swift of the iOS backup, `BackupFormat.swift`, `Argon2id.swift`, `Argon2idNative.swift` and `BackupCipher.swift` in `modules/flust-backup/ios`, imports nothing of Expo or UIKit, so it builds alone. `scripts/backup-ios-check.sh` builds it with `modules/flust-backup/check/backup_check.swift`, the reference code and flust's function in C, with `swiftc` and the C compiler of a Mac, and runs it on `test/fixtures/backup-format.tsv`: every stored and file vector, with the nonces of the vectors, both keys derived through the cipher with the reference Argon2id from the passphrase as typed, the second in NFD, a file sealed under each key opened from its passphrase, and the refusals of Android's `BackupCipherTest.kt`. It needs CryptoKit, so it runs on macOS only, in the `ios-build` job ([0054](../decisions/0054-encrypted-backup.md#update-2026-12-18-the-backup-on-ios)):

    scripts/backup-ios-check.sh

The dialogs, the module's glue and the time of a derivation are checked on an iPhone ([Manual checklist](manual-checklist.md#ios)).

### Swift on iOS

The Swift of `modules/flust-backup`, `modules/flust-filter`, `modules/flust-video` and `modules/flust-privacy` has XCTest unit tests in `ios/Tests/` of each module, in the CocoaPods test spec `Tests` of its podspec, which the pod's own sources leave out ([0063](../decisions/0063-ios-unit-tests.md)). They run on an iOS simulator, on the Foundation, CryptoKit, Security and file system of iOS, against the pods built as for the app, in Debug:

- `FlustBackup`: the tests of Android's `BackupCipherTest.kt`, `BackupVectorsTest.kt` and `Argon2idTest.kt`, the vectors of `test/fixtures/backup-format.tsv`, read where the repository is, with both keys derived through the cipher by the reference Argon2id of the pod, the RFC 9106 vector and the one without a password through `flust_argon2id`, the temporary copy of a save with its data protection, the bounded read, the read back, `ClearedBytes`, and how a dialog ends when flust locks, with a stand-in for the dialog.
- `FlustFilter`: the rules of the Screen Time filter, `ScreenTimeFilter.swift`, over a stand-in for Screen Time, with Apple's own types for the policy, the statuses and the errors. The cap of 45 names, the names given to the policy, turning on and off, a store that does not keep or clear the policy, the state in each authorization status, the code of each error, and that only the request asks for the authorization. The rules of the blocked apps, `AppBlocks.swift`, are tested the same way: adding never removes, a store that does not read back gets what it held before, at most 50 of each kind, and a value keeps the text it already has. So are those of the kept apps, `KeptApps.swift`: turning on never clears, turning off writes nil and clears, and a store that still holds the setting is a failure that can be tried again.
- `FlustVideo`: the erase marker, as Android's `EraseMarkerTest.kt`, plus a folder that is not there, which holds no marker, and a marker whose content cannot be read, which is still found.
- `FlustPrivacy`: the clock of the lock's wait, `ElapsedClock.swift`, which refusal of iOS counts as a phone without a passcode, `Passcode.swift`, and which screen closes the share sheet, again until it has closed, `ShareSheet.swift`, and the action of the icon, whose tap is taken once, `IconAction.swift`.

On a Mac with Xcode, CocoaPods and an iOS simulator, after `pnpm install`:

    scripts/ios-unit-tests.sh

It regenerates `ios/` with `FLUST_IOS_TESTS=1`, which makes `plugins/with-ios-unit-tests.ts` declare the test specs in the Podfile, installs the pods, then runs `xcodebuild test` on the scheme `<Pod>-Unit-Tests` of each pod. It prints each test with its result and the counts of each pod, and keeps the logs and result bundles in `ios/build/unit-tests/`. `IOS_SIMULATOR` gives the UDID of a simulator (`xcrun simctl list devices available`); by default it takes the first iPhone of the newest iOS. It exits with 1 when a test fails, does not build, or no test ran for a pod, and with 2 when it cannot run. Since `ios/` is replaced with the test specs, prebuild again with `--clean` before building the app. To run one test from Xcode, open `ios/flust.xcworkspace` after the script and pick the scheme of the pod.

No build that ships has the test specs: the variants leave them out without `FLUST_IOS_TESTS` (`app.config.test.ts`), and `scripts/check-ios-release.sh` fails on an app with a test bundle, XCTest, or a binary linked to XCTest. `scripts/ios-unit-tests.test.ts` runs the script with pnpm, CocoaPods, `xcrun` and `xcodebuild` replaced by scripts. `scripts/check-ios-release.test.ts` runs the release check on small app folders, with `plutil` and `otool` replaced by scripts: the URL scheme, the encryption key, the development client, test code in the app or linked to it, an extension, the entitlements of the prebuilt project, and the missing tools or files that stop the check.

The two checks of the backup differ. `scripts/backup-ios-check.sh` builds four files with `swiftc` and runs them on macOS: it takes a minute, needs no pod, and runs first in `ios-build`. The simulator tests build the pods as the app does, run on iOS rather than macOS, and also cover the file helpers, the erase marker and the clock. A simulator is still not a phone: it runs on the Mac's processor and clock, keeps no data protection, so a file's protection class may be neither reported nor enforced, and never sleeps on its own. Those stay in the [manual checklist](manual-checklist.md#ios).

The simulator tests do not call the real Screen Time service, so `SystemScreenTime.swift` is only compiled, apart from its reading of Apple's statuses and errors. The [flows on iOS](#on-ios) call it on a simulator: the dialogs, a refusal, the access given, what the store keeps after a relaunch. Only an iPhone, with the entitlement granted, can confirm it, and show the status after a removal in Settings and what is blocked.

## What to test

Tests target business logic and sensitive code:

- encryption and key handling,
- storage,
- streak calculation,
- date handling (time zones, day boundaries).

`src/domain/statistics.test.ts` checks the statistics in Paris, New York and Tokyo, across a summer time change: the calendar agrees with the week strip on any journey, and the streaks add up to the total clean days ([0059](../decisions/0059-statistics.md)).

`src/domain/reminder-suggestion.test.ts` checks the suggested reminder at the edge of each threshold: the weeks, the days, the share of all the events, one single bad day, a backdated lapse, the change to summer time, another zone, and the wait after an answer ([0072](../decisions/0072-reminder-suggestion.md)).

`src/domain/breathing.test.ts` checks the breathing rhythms: their seconds, that each phase starts where the last one ended, so that the flower never jumps, and that any time falls in the right phase. `src/features/emergency/emergency-screen.test.tsx` changes the rhythm over a real database: a new breath, the same countdown, and the same rhythm at the next visit ([0074](../decisions/0074-more-ways-through-an-urge.md)). It also hides the plans and the reasons, and checks that they never show before the choice is read, nor when it cannot be. The trusted person has the same checks there: written to between the two, hidden with them, alone without them, late, or not readable ([0075](../decisions/0075-trusted-person.md#update-2027-01-01-on-the-urge-screen)).

`src/domain/wave-puzzle.test.ts` makes thousands of puzzles at random: a solver that only sees the tiles finds a way through each one, and none is given already solved. The tests of `src/features/exercises/` play each exercise to its end, and check that the wave rests, stops together with the sentences after five minutes, stops when it is covered and stays still with Reduce Motion on. `src/features/emergency/emergency-screen.test.tsx` checks over a real database that the exercises and the breathing are one visit, that "J'ai tenu" ends it from each of them, and that the backup is the same before and after ([0074](../decisions/0074-more-ways-through-an-urge.md)). `test/take-a-moment.test.tsx` opens the breathing and the exercises from "Parcours" in the whole app: every table is the same before and after, the rhythm is the one of the urge screen, the phone sleeps after 20 minutes, and the urge screen can open over them.

`test/short-reads.test.tsx` goes through the four [short texts](../decisions/0076-short-texts.md) in the whole app, with the button and with swipes: every table is the same before and after, only the page in view is found by a screen reader, "Où aller en France" follows the region, and the same text stays in view when the pages change their width. `src/features/reads/reads-screen.test.tsx` checks that one wave of the four moves. `src/ui/read-waves.test.ts` checks the shape of each wave, and `test/reads-fit.test.ts` measures the texts in the four languages with the font files.

`test/out-of-date.test.tsx` makes the journal, the statistics and the reasons and plans fail as they are read again: what was there stays, the notice comes, is heard then and after each new try that fails, and goes, and someone who is writing a reason sees none of it.

`src/ui/wave.test.ts` reads back the paths of the waves at many moments, heights and taps: the veils are the ones of the mock-up, never leave their height, are never as thin as a line on any width of screen, and a tap parts them without breaking any of this. `src/ui/ride-veils.test.ts` does the same for the wave of "Surfer l'envie": no veil goes over its crest, and the ball is on it. `src/features/shared/use-short-tap.test.tsx` checks what counts as a tap: not a hold, a drag, a scroll or two fingers ([0070](../decisions/0070-lines-that-move.md#update-2026-12-30-veils-of-silk-that-answer-a-tap)).

`src/domain/ranks.test.ts` checks the yearly seals with fast-check: the year never goes back as the total grows, the days of the year stay between 0 and 364, a seal is never announced below year 2 or twice, and the next one is reached at the first instant of its year ([0061](../decisions/0061-yearly-seals.md)).

`fc.assert` and `fc.sample` return a promise, so each test awaits them, and a helper around them is awaited too. A property left alone would not fail its own test: ESLint rejects it ([Conventions](conventions.md#lint-rules)).

What not to test:

- snapshots,
- trivial renders (a component that only displays its props),
- third-party libraries.

Every fixed bug gets a test that reproduces it.

## Storage

`src/data/` is tested without a device:

- SQL runs on `node:sqlite`, built into Node, in memory. `test/fakes/fake-disk.ts` models the database directory as serialized databases tagged with the key they were created with. Opening one with another key fails on the first read, as with SQLCipher. A file can be damaged on purpose, and a copy can be cut short halfway, as when the process dies during it.
- `test/fakes/fake-key-store.ts` replaces the keystore and the random source. The keystore can fail on read, write or remove, or drop writes.
- `test/fakes/fake-storage.ts` wires both into the dependencies `openStorage` takes, and gives tests a second connection to set up or inspect rows.
- `src/data/keystore-failure.test.ts` keeps the keys of the database and of the error log under one key, as Android does, and checks a Keystore that fails for a while, a key that is gone, a file of the keys that cannot be read, and a disk that refuses them. `scripts/secure-store-patch.test.ts` checks that expo-secure-store is patched and built from source.
- `test/root-gates.test.tsx` renders the root layout with its real gates over these fakes: the order in which they look for the erase marker, count the launch and open the database, two roots in one process, safe mode when an erase cannot finish, safe mode after a retry when the key of the database never reads, repeated taps that must not reach an erase, and an erase that leaves only the iPhone filter.
- `test/filter-journeys.test.tsx` runs the whole app, with its real routes, gates and database, over the stand-in below: turning the filter on, relaunches, the access removed and given back, erasing and restoring, and a request with the filter's screen open twice. `test/filter-request-android.test.tsx` has the last one for Android.
- `test/open-once.test.tsx` runs the whole app over these fakes, opens each file of `src/app` and taps twice, before anything is drawn again, on each button and link that shows as the screen opens: none may open two screens. The rows inside a sheet, the choices and the switches are not tapped. It also checks that two taps never log two lapses, and that two backs close one screen, then that a second tap 200 ms after the first does nothing on what has just come: the next step, a sheet, the help, the lapse screen or what was under them. It then measures, with `test/heights.ts`, that every pushed screen has its title at the same height, and that nothing to tap is under 48 points but the days of a calendar. `test/touch.ts` gives a tap as a touch that begins and ends, `src/ui/pressable.test.tsx` checks what a control does with one, and `test/late-taps.test.tsx` when the sheets hold one back ([0048](../decisions/0048-router-per-root.md#update-2026-12-28-a-late-tap-does-nothing)).
- `test/unanswered-prompt.test.tsx` renders the backup, export, restore, check and lock settings screens over a phone's check that never answers, then answers too late ([0023](../decisions/0023-app-lock.md#update-2026-12-24-a-system-screen-that-never-answers)).
- `test/urge-from-the-icon.test.tsx` runs the whole app with a stand-in for the action of the icon: a tap that starts flust, over another screen, over a note being written, on an urge screen already open, on one left open for hours, behind the lock, given up at the lock and before the onboarding ends, with the visits recorded each time ([0073](../decisions/0073-urge-from-the-icon.md)).
- `test/dialog-under-lock.test.tsx` renders the backup, export, restore and check screens behind the real lock, with an iPhone's file dialog left open when flust locks ([0023](../decisions/0023-app-lock.md#update-2026-12-25-the-file-dialogs-of-ios-close-with-the-lock)).
- `test/fakes/fake-screen-time.ts` stands in for the iPhone side of `modules/flust-filter`: the authorization, Apple's store, and any call that fails, waits or never answers. It follows what Apple documents and what the Swift module does. What Apple does not document, such as whether the authorization settles by itself after a launch, each test names as a possibility, and the [manual checklist](manual-checklist.md) checks it on an iPhone. The filter screen and the onboarding step run over it, and over a stand-in for the Android module in `filter-screen-android.test.tsx`.
- `src/data/migrations/frozen-migrations.test.ts` records the SHA-256 of each published migration file and fails if one changes.
- `src/data/restore-database.test.ts` restores a snapshot on another phone over these fakes: the data replaced, an older schema brought up to date, refused content that leaves the data in use, and a stop before the restored database takes its name. It also checks a backup without restoring it: the same backups taken and refused, every file of the phone as it was, and a launch after a check cut short. `test/check-a-backup.test.tsx` does it from "Tes données" in the whole app ([0054](../decisions/0054-encrypted-backup.md#update-2027-01-01-check-a-backup)).
- `src/data/backup-repository.test.ts` fails when a migration adds a table that is neither in the backup nor left out of it, so each new table gets a decision ([0054](../decisions/0054-encrypted-backup.md)).
- `src/features/export/export-document.test.ts` fails when a migration adds a column the readable export neither reads nor leaves out, and checks the export of a database over these fakes: local times with their offset, the choices in the app's language, values flust cannot read kept as stored, and no setting or key ([0055](../decisions/0055-readable-export.md)).
- `src/data/statistics-repository.test.ts` reads what the statistics need over these fakes, and drops what this build cannot read while keeping the rest of the row ([0059](../decisions/0059-statistics.md)).

The adapters in `src/data/native/` only forward to Expo modules and are excluded from coverage. Encryption itself, the keystore and backups are checked by hand on devices:

1. After a first launch, pull the database (`adb exec-out run-as org.fnyxgroup.flust.dev cat files/SQLite/flust.db > flust.db`). `sqlite3 flust.db .tables` must fail with "file is not a database", and `strings` must show no data.
2. Relaunch: the data is still there.
3. Key missing, Android: expo-secure-store keeps its entries in the app's shared preferences. Delete them with `adb shell run-as org.fnyxgroup.flust.dev rm -r shared_prefs`, keeping `files/SQLite`, then relaunch. The reset screen appears, and erasing starts fresh.
4. Stale key, iOS: delete the app and install it again. It starts fresh without an error.
5. Damaged file: overwrite `files/SQLite/flust.db` with random bytes through `run-as`. The reset screen appears. Do it again on a database with data, with one page alone replaced (`dd if=/dev/urandom of=files/SQLite/flust.db bs=4096 seek=3 count=1 conv=notrunc`): the reset screen appears too. Page 4 is the root of a table. Most other pages give the reset screen, but in a larger database some give the retry screen instead, then safe mode, since SQLCipher does not say why it stopped, and a page that holds nothing any more changes nothing ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-28-an-error-that-may-pass-is-never-taken-for-damage)).
6. Migration: install a build at schema 1 and add data, then a build with a test migration 2. The data is kept. With a test migration that throws, the data is kept and the retry screen appears.
7. Migration interrupted: kill the app during a test migration that waits. The next launch restores the backup.
8. Backup, Android: `adb shell bmgr backupnow org.fnyxgroup.flust.dev` reports the app as not eligible, and the merged manifest has `allowBackup="false"` and `@xml/data_extraction_rules`.
9. Keystore before first unlock, iOS (real device): restart the phone, and launch the app before unlocking it, once a background launch exists. The retry screen appears, never the reset screen.
10. In airplane mode: a first launch and a relaunch work.
11. Error log: after an error, pull `files/diagnostics.bin` through `run-as`. `strings` must show nothing readable.
12. Safe mode: start the app and force-stop it during the splash screen twice (`adb shell am start -n org.fnyxgroup.flust.dev/.MainActivity`, then `adb shell am force-stop org.fnyxgroup.flust.dev`). The third launch opens safe mode. "Try again" starts normally; the report asks for the phone's authentication, then shows its text before the share sheet; erasing starts the onboarding. Then, with a screen error shown on the journal tab, switch tabs and open the report: the error is listed once, on the journal.

## Accessibility

`src/ui/theme.test.ts` checks the contrast of each listed text pair and shape in every theme, faded colors included, `src/ui/control-opacity.test.ts` that a disabled control stays faint, and ESLint requires a role on every `Pressable` and a label on every `TextInput` ([0032](../decisions/0032-accessibility-pass.md)). Layout at large text sizes and what a screen reader says are checked by hand, on Android with TalkBack and on iOS with VoiceOver:

1. Text scale 1.3, the largest before layouts change: the urge segmented control keeps every label whole, on one row or in two rows of two on a large display size, the rank names fit three columns, and the help and plan rows fit side by side.
2. Text scale 2.0: the urge segmented control keeps every label whole, in rows of two or one per row, wheel rows and tab labels fit, the rank grid shows two columns, the lock buttons can be reached, the reminder time chip keeps its padding, a long note title wraps, and the capped texts of the decision stay inside their places, the breathing phase name inside the heart of the flower.
3. Screen reader: each control is announced with its role and label, disabled buttons as disabled, the calendar days with their full date. What changes without a new screen says its title, once and whole: each step of the onboarding, forwards and back, the list of the exercises, each exercise and each of its steps, "Sauvegarde enregistrée", and what safe mode opens. Disabled buttons, the lapse undo button while it works included, look clearly fainter than available ones.
4. Reduce Motion (Remove animations on Android): screens fade instead of sliding, the breathing flower stays open, and the exercises work without a movement.

## End-to-end

Maestro flows in `e2e/maestro/` run the main journeys on the production release APK, on an Android emulator, before each release ([0031](../decisions/0031-end-to-end-tests.md)). On Android they run locally only, not in CI; the [iOS ones](#on-ios) run in both. Set up Maestro and the emulator as in [Setup](setup.md#end-to-end-tests), build the APK as in [Release](release.md#local-production-build), then:

    scripts/e2e-android.sh                       # every flow
    scripts/e2e-android.sh e2e/maestro/flows/journal.yaml
    scripts/e2e-android.sh --font-scale 2.0      # every flow with the largest text
    scripts/e2e-android.sh --layout --font-scale 1.5 --density 460   # the layout check at one size
    scripts/e2e-android.sh --matrix              # the layout check at the corner sizes
    scripts/e2e-android.sh --full-matrix         # the layout check at every size, before a release

Each flow starts with the app's data cleared and goes through the onboarding in English (`common/onboard.yaml`), then checks one journey: the home screen, the emergency screen, a lapse and its undo, a check-in, a journal note written, edited and deleted, a reminder turned on and off, the app lock, the help numbers, a trusted person added, found in the help and removed, the theme chosen in the settings and read back after a restart, "Prendre un moment" with its breathing and its two exercises, the rhythm chosen there found on the urge screen, the four short texts of "À lire", double taps on the steps of the onboarding, erasing everything, and the content filter: its onboarding step, its screen, and the delay to turn it off, cancelled and read back after a restart. The filter flows tap Android's VPN dialog on the emulator; Android keeps that consent across a clear of the app's data, so the flows accept the disclosure and the dialog only when they show. Selectors are the English texts and screen reader labels, and the emulator's system language must be English. The onboarding and erase flows also stop and relaunch the app, so the data is read back from storage. Nothing is dialed and nothing leaves the emulator.

The script checks the APK with `scripts/check-android-release.sh` first, refuses any device that is not an emulator (by its serial and its `qemu` property), and sets a screen lock PIN for the lock flow, removed at the end. When the emulator already has a screen lock, `E2E_PIN` must hold its PIN (`E2E_PIN=1234 scripts/e2e-android.sh`); the script then leaves the lock in place. It runs Maestro with its analytics, update check and test analysis notice turned off.

During the run, the script records the app's log from `adb logcat` into a temporary file: the app's own lines, and the system's lines that name the package, which show each start of the app's process and any death or restart. When a flow fails or the run is interrupted, the script prints the file's path; when every flow passes, it deletes the file. A flow that ends on an unexpected screen can then be checked for a process restart.

The script exits with 0 when every flow passes, with 1 when a flow fails or the release check finds something the build must not ship, and with 2 when it cannot run: a missing tool or APK, a bad option, not exactly one emulator, an `E2E_PIN` that does not match, or a release check that cannot read the build.

### Layout

The flows of `e2e/maestro/layout/` walk the app in French, one screen per flow, from the welcome screen through the onboarding, home, the emergency screen, the list of its exercises, each exercise, the list of its rhythms, the calm screen after "J'ai tenu", the check-in, a lapse, the journal and a new note, the ranks, the statistics, "Prendre un moment" from its top to its end and what it opens, the texts of "À lire", the settings and each screen they open, and the states that change a layout most: the start step's calendar, the rank unlock screen, a journal with a note, the check-in reminder with its time chip, the filter's disclosure sheet and the filter inactive with its reason, home with the line of a lapse and its undo, the lock screen and the help opened from it. The script takes Android's VPN consent away from flust before each pass, so that the disclosure sheet shows, and turns on a strict Private DNS around the flow of the inactive filter. The low mood card, safe mode and the error screens are not in the matrix and stay in the [manual checklist](manual-checklist.md) ([0050](../decisions/0050-layout-matrix.md)). After each flow, the script dumps the screen with `maestro hierarchy` and `scripts/check-layout.ts` checks it: no texts or controls overlap, none outside a view that scrolls reaches the tab bar, a system bar or a side of the screen, no control inside one is cut at its side with its label, no view that scrolls runs under a bar, no text is squashed, and no word breaks over lines, on its own or beside a value. At a font scale of 1.0 or less and a default display, a swipe inside home's scrolling content, from its top, must not move it, nor the one of the day of a lapse from 780 dp tall. Each problem is printed with the screen, the text or label and its bounds in pixels. The rules are in `scripts/layout/rules.ts`, tested by `scripts/layout/rules.test.ts`.

A full run ends with two layout passes, font scale 1.0 at the emulator's density and 2.0 at the largest display size. `--layout` runs one pass, at the font scale and density given or the emulator's own. `--matrix` runs the corners of the display sizes Settings offers on the emulator, five on a 1080 by 2400 pixel screen at 420 dpi (356, 420, 460, 500 and 540 dpi): font scale 0.85 at the smallest, 1.0 at the default, 1.3 at the largest, and 2.0 at the smallest and the largest. It ends with home on a 750 by 1440 pixel screen at 320 dpi, 720 dp tall, which must not scroll. It takes about 30 minutes. `--full-matrix` runs every combination of the seven font scales of Android 14 and later, 0.85, 1.0, 1.15, 1.3, 1.5, 1.8 and 2.0, and the five display sizes, then the same home check. It takes more than four hours, and is a check before each release. The script restores the font scale, the density and the screen size at the end, and prints the folder that keeps each dump and each flow's Maestro output.

The check reads bounds already clipped by the views around them, so a text cut inside its own frame, by a line limit for instance, is not seen, nor a control pushed entirely off screen: the flows assert the controls that must show, such as the urge button on home.

What the flows cannot check, such as safe mode, time zone changes or TalkBack, is in the [manual checklist](manual-checklist.md).

### On iOS

The `ios-e2e` job of `native.yml` runs the flows on an iPhone simulator, on a production Release build with no development client and no Metro. On a Mac with Xcode and Maestro, build the app signed to run locally ([Release](release.md#local-ios-build)), then:

    scripts/e2e-ios.sh                              # every flow
    scripts/e2e-ios.sh e2e/maestro/ios/lock.yaml

The flows of `e2e/maestro/flows/` are the ones of Android, with a platform condition where the systems differ: the way back, the dialog for notifications, how the breathing guide is read, the title of the filter step, and the country list of the help screen, where a row hidden behind a button counts as visible on iOS. The ones tagged `android` are left out by `e2e/maestro/config-ios.yaml`: the app lock with a PIN, the VPN filter and the double taps, which Maestro does not make fast enough there. `e2e/maestro/ios/` has the ones of iOS:

- `relaunch.yaml`: a check-in and a note are still there after the app is stopped and opened again.
- `lock.yaml`: the app lock with Face ID: turned on, asked for again after leaving and after a restart, and still locked after a face that is not the right one.
- `filter.yaml`: the filter screen when the person says no. Private browsing is announced above the button, "Not now" changes nothing, and a refusal in either of Apple's two dialogs leaves the filter off, with none of flust's messages for a failure. It is still off after a relaunch.
- `filter-onboarding.yaml`: the same notice and refusal on the onboarding step.
- `filter-on.yaml`: the access given with Face ID. The filter reads as on, after a relaunch too, its turning off waits 20 minutes and can be cancelled, and erasing everything turns it off.

The dialogs, the access and the store are Apple's, on the simulator: flust has no stand-in for them. The two flows that refuse run before the one that accepts, since the access may outlive a new install of the app. What the filter blocks is not checked: the flows open no site.

The script checks the app with `scripts/check-ios-release.sh`, refuses one with no signature, which would have no keychain, and creates a simulator of its own: the type of the first iPhone of the newest iOS installed, in English, with the keyboard's corrections off, Face ID enrolled, and the services of iOS for push and widgets off, which flust does not use and which slow a new simulator down. It waits for the machine to settle before the first flow, and says how long that took. It deletes that simulator at the end and touches no other. `scripts/simulator-face.ts` shows a face to the simulator when a flow asks, since Maestro has no command for it: it listens on the machine itself for the time of the run. Maestro runs with the same three settings as on Android. When a flow fails or the run is interrupted, the script prints the folder that keeps Maestro's logs, screenshots, screen hierarchies and the simulator's log of each flow; when every flow passes, it deletes what the run wrote. `--app`, `--ios` and `--output` change where the app, the prebuilt project and that folder are. It refuses an `--output` folder that already holds something.

It exits with 0 when every flow passes, with 1 when a flow fails or the release check finds something the build must not ship, and with 2 when it cannot run, on a machine that stays too busy for 15 minutes among others. `scripts/e2e-ios.test.ts` runs it with `xcrun`, Maestro and the release check replaced by scripts.

There is no layout check on iOS yet.

## Where

Test files live next to the code they test: `streak.ts` -> `streak.test.ts`.
