# 0063 Swift unit tests on an iOS simulator

## Context

flust has no iPhone to test on. The Kotlin of `modules/` has JVM tests in CI, but the Swift of `modules/flust-backup`, `modules/flust-video` and `modules/flust-privacy` was only compiled, by the `ios-build` job of the native builds ([0037](0037-ci-native-builds.md)). `scripts/backup-ios-check.sh` runs the Swift of the backup format on the macOS runner itself ([0054](0054-encrypted-backup.md#update-2026-12-18-the-backup-on-ios)), on macOS's Foundation and CryptoKit, not iOS's, and without the pod, the file helpers, the erase marker or the clock of the lock. 0054 and [0062](0062-ios-argon2id.md) left an XCTest job undecided.

## Decision

### The tests

- Each pod with Swift has XCTest unit tests in `modules/<module>/ios/Tests/`, in a CocoaPods test spec named `Tests`. The pod's own sources leave `Tests/` out (`exclude_files`), so the tests never reach the pod, nor the app.
- `FlustBackup`: the cipher test by test as Android's `BackupCipherTest.kt`, the vectors of `test/fixtures/backup-format.tsv` as `BackupVectorsTest.kt`, both keys also derived through the cipher with the reference Argon2id the pod ships, the rules of `Argon2idTest.kt`, the RFC 9106 vector and the vector without a password through `flust_argon2id`, and the file helpers that need no dialog: the temporary copy of a save, its data protection, the bounded read, the read back and `ClearedBytes`. The fixture is read where the repository is, since a simulator sees the Mac's files.
- `FlustVideo`: the erase marker as Android's `EraseMarkerTest.kt`, on the file system of iOS, and what differs: a folder that is not there holds no marker, and a marker whose content cannot be read is still found.
- `FlustPrivacy`: the clock of the lock's wait, moved into `ElapsedClock.swift` so that a test can call it without Expo. The icon of the discreet mode needs UIKit's application and stays a manual check.

### How they run

- The test specs come into the Podfile only when `FLUST_IOS_TESTS` is `1`: `plugins/with-ios-unit-tests.ts` then declares the three pods with `:testspecs => ['Tests']` just before `use_expo_modules!`, which leaves a pod already declared as it is (`scripts/ios/autolinking_manager.rb` of `expo-modules-autolinking` 58.1.0, line 73). Expo's own option for tests, `use_expo_modules!(includeTests: true)` or `use_expo_modules_tests!`, would add the test specs of every Expo module that has some, such as `ExpoModulesCore`, which need the `ExpoModulesTestCore` pod that flust does not have (lines 99 to 109).
- CocoaPods makes a test bundle per pod, `<Pod>-Unit-Tests`, without a host app, and a scheme for it. `scripts/ios-unit-tests.sh` regenerates `ios/` with the test specs, installs the pods, runs `xcodebuild test` on each scheme on an iPhone simulator, the newest available by default, then prints each test with its result and a summary of each pod from the result bundle. It fails on a failed test, on tests that do not build, and on a pod where no test ran.
- `ios-test`, a job of `native.yml`, runs it on `macos-26`, on the same dispatch as `ios-build`, `ios` or `both`, and next to it. Never on a pull request: macOS minutes are the dearest, and no pull request waits for it. It is not a required check, like the other native jobs.
- No build that ships has the test specs: EAS and `ios-build` build without `FLUST_IOS_TESTS`. `app.config.test.ts` checks that the variants leave them out, and `scripts/check-ios-release.sh` fails on an app with a test bundle, XCTest, or a binary linked to XCTest.
- `scripts/backup-ios-check.sh` stays: it runs in a minute, before the build, and fails early on the format. The simulator tests come after a pod install and a build of the pods.

### Rejected

- A test target added to the app's Xcode project by a config plugin: more code to keep up with the template, for what CocoaPods already does.
- The tests in the `ios-build` job, after the release build: the release build would have to be undone, `ios/` regenerated with the test specs, and a failing release check would hide the tests.
- A Swift package with its own tests, run by `swift test` on the Mac: macOS's runtime again, not iOS's, and a second build of the same files.

Decided on 19 December 2026, with the iPhone roadmap.

## Consequences

- The Swift of flust runs on an iOS runtime before an iPhone has run it: Foundation, CryptoKit, Security, the file system and the reference Argon2id built by the pod, as in the app.
- A simulator is not a phone. It runs on the Mac's processor and clock, keeps no data protection, so a file's protection class may not be reported or enforced, never sleeps on its own, and has no Secure Enclave. Data protection before the first unlock, the clock during a sleep, the time of a derivation on a phone and the dialogs stay in the [manual checklist](../development/manual-checklist.md#ios).
- A Swift regression is caught only by an `ios` or `both` run, as before, but by its tests and not only its build.
- An `ios` run takes a second macOS runner, for about 12 minutes, next to the 20 of the build. Since 23 December 2026, it takes a third one for the [end-to-end flows](0031-end-to-end-tests.md#update-2026-12-23-the-flows-on-ios-in-ci), for 30 to 40 minutes.
- The pods are built in Debug for the tests, so the derivations of the vectors take a few seconds each on the runner: no measure of a phone.
- On 19 December 2026, on the `macos-26` runner of GitHub, on the iPhone 17 Pro simulator of iOS 26.5, the 60 tests ran: `FlustBackup` 46, of which 45 passed and the one of the data protection class was skipped, the simulator reporting none, `FlustPrivacy` 3 and `FlustVideo` 11, all passed.
