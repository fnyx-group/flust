# 0043 Third-party licenses

## Context

Most of what flust ships is other people's code: JavaScript packages in the bundle, and Maven modules, Expo and React Native libraries and native code compiled into them in the APK. Their licenses ask for their notices to ship with the app. Until V0.2, lot 4, the Licenses screen covered only the filter's lists ([0039](0039-filter-lists-and-licenses.md)). Google's `oss-licenses` plugin needs Google Play services, which flust does not ship ([0021](0021-local-notifications.md)). `pnpm licenses list --prod` lists about 500 packages, the build tools that `expo` depends on included, while the bundle holds about 60.

## Decision

- The notices come from what the release build really ships, not from the declared dependencies:
  - the npm packages in the source map of the release bundle, with the license that `pnpm licenses list --prod --json` gives and every license or notice file of the package. A bundled package that is not a production dependency fails the build;
  - the Maven modules of the `releaseRuntimeClasspath` of `:app`, with the licenses of their POMs, following parent POMs, read by the Gradle init script `scripts/licenses/report.gradle`. A module published from inside an npm package, as Expo's are, and each library project, are read from that package;
  - the native libraries and notice files of the APK, which `licenses/native.json` maps to what they hold: the module that builds each `.so`, and the code compiled into it without a Gradle module of its own, such as Folly, glog, SQLCipher, OpenSSL, libjpeg-turbo or zstd. A library or a notice file of the APK that the map does not cover fails the build, and so does an entry of the map that the APK does not hold.
- `licenses/overrides.json` gives the text, and when needed the license, of what does not ship a text the build can read: a package without a license file, or a Maven module, whose POM names its license without its copyright line. The texts sit in `licenses/texts/`, copied from their upstream repositories. Apache-2.0 modules without an override get the license text. An override that nothing uses fails the build.
- The allowed licenses are in `scripts/licenses/allowed.ts`: 0BSD, Apache-2.0, BSD-2-Clause, BSD-3-Clause, BSL-1.0, CC0-1.0, ISC, MIT, MPL-2.0, the Unlicense, Zlib, SQLite's blessing, IJG for libjpeg-turbo, OFL-1.1 for the font packages only, the LLVM exception, and, for the code compiled into Hermes only, netlib's dtoa, Unicode-3.0 for the tables generated from the Unicode Character Database, `LicenseRef-Unicode-ConvertUTF` for the older Unicode, Inc. notice of llvh's ConvertUTF, which has no SPDX identifier, NCSA for llvh, the LLVM copy of before the relicensing, and PSF-2.0 for the portions of Python's `math.fsum` in its `Math.sumPrecise`: all five are permissive and ask for their notice, and PSF-2.0 also asks whoever changes Python's code for a summary of the changes, which falls on Hermes, not on flust, which ships it unchanged. They pass only for a component whose version is that of the Hermes module or pod that bundles it. A choice passes when one side is allowed; a combination when every part is. GPL, LGPL, AGPL and CC-BY stay out, as for the lists.
- Each dependency must have a text, and a notice license such as MIT, BSD or ISC must have its own copyright line: a template text fails.
- `scripts/update-licenses.sh` writes `src/features/settings/third-party-licenses.json`, which is committed, so a change of dependency shows in review. The file stores each text once, the libraries pointing to it, since most share the Apache or the MIT text.
- `pnpm test` checks the committed file: allowed licenses, texts present, no unused text, and the version of each npm package it names found in `pnpm-lock.yaml`, so that a dependency update without a new file fails on its pull request. The `android-release` job of `native.yml` builds the production APK and runs `scripts/update-licenses.sh --check`, which fails when the file differs from what the build ships. It runs by hand, on a pull request that changes `licenses/`, `scripts/licenses/`, the file or the dependencies, and before each release ([0037](0037-ci-native-builds.md)).
- The Licenses screen shows two groups: the filter's lists, and the libraries of the app, each with its name, version and license, and its text on a tap. It is offered on Android only until the iPhone's notices exist, which the [update of 2026-12-17](#update-2026-12-17-the-iphone) brings.
- No plugin and no new dependency: the report is an init script, the rest runs on Node and `unzip`.

## Consequences

- A dependency update that brings a new library, a new `.so` or a license not allowed fails CI until the file is regenerated, or until the new code is mapped, given a text or removed.
- The version check reads the lockfile only, so it catches an npm update on every pull request, not a Maven or native one, which the `android-release` job alone sees.
- The file is generated from a production prebuild only. The development variant links the development client, which production leaves out ([0044](0044-production-modules.md)), and would list it.
- The release classpath lists modules that R8 then removes from the APK, such as the masked view. They stay listed: listing too much is harmless, and reading the dex files for each module would not be reliable.
- `licenses/native.json` is kept by hand from what each `.so` holds. The check catches a new library, not new code compiled into a library already mapped. Versions of the code inside Fresco, zstd-kmp and Hermes are shown as the version of the module that bundles them. Since 17 December 2026 the map also lists the third-party code compiled into `libhermesvm.so`, read from the Hermes sources at the version React Native pins and found in the binary.
- The texts of `licenses/texts/` are copied once and reviewed like code. A text that changes upstream changes only when someone copies it again.
- The Android notices file, which ships in the JavaScript bundle, lists about 300 libraries, and its size is about 225 KB.

## Update, 2026-12-17: the iPhone

Until then, the Licenses screen was offered on Android only. Its file listed what the APK ships, and the iPhone app ships other code: its own pods, and a bundle of its own, in which Metro takes the `.ios.ts` files and the packages they import.

- Each platform has its own file, in the same format, each text stored once: `src/features/settings/third-party-licenses.android.json`, the former `third-party-licenses.json`, and `third-party-licenses.ios.json`. `third-party-licenses.android.ts` and `third-party-licenses.ios.ts` read them, so each bundle holds only the notices of its own platform.
- `scripts/update-ios-licenses.sh` writes the iOS file from the production prebuild, after `pod install` and the Release build:
  - the npm packages in the source map of the Release bundle, which the bundling step of `xcodebuild` writes to `ios/build/main.jsbundle.map` when the build is given `SOURCEMAP_FILE`, read as on Android;
  - the pods of `ios/Podfile.lock`. A pod used in place from an npm package, as most Expo and React Native pods are, is that package, with its license and its license files. flust's own pods, in `modules/`, are left out. Every other pod must be in `licenses/ios.json`, which says what it holds, as `licenses/native.json` does for the native libraries of the APK: a pod that CocoaPods downloads, even from a podspec of a package, since what it downloads can be another project's code, such as Hermes in `hermes-engine` and Folly, glog, Boost, double-conversion, fmt, fast_float and SocketRocket in `ReactNativeDependencies`, and a pod that `pod install` writes, such as the codegen and the facades that stand for those libraries. A downloaded pod of a package also counts as that package, as Expo's precompiled modules do. The map also names the code compiled into a pod of a package without a pod of its own, such as SQLCipher and SQLite in expo-sqlite. A pod the map does not cover fails the build, and so does an entry of the map that the Podfile.lock does not hold. A component's version can be the version of a pod in the Podfile.lock, alone or, with `of: "pod:<name>"`, after the pod's name, for code that a downloaded pod bundles, such as what Hermes compiles into `hermes-engine`.
- The rules stay the same for both platforms: the allowed licenses of `scripts/licenses/allowed.ts`, a text for each dependency with its own copyright line for a notice license, and the texts of `licenses/texts/`. `licenses/overrides.json` serves both platforms. An npm override may serve one platform only: each build reports only the unused overrides of its own kind, Maven on Android, and `pnpm test` fails on an override that neither committed file uses.
- `pnpm test` checks both committed files as it checked the Android one: allowed licenses, texts present, no unused text, each version once, and the npm versions found in `pnpm-lock.yaml`.
- The `ios-build` job of `native.yml` runs `scripts/update-ios-licenses.sh --check`, which fails when the committed file differs from what the build ships. It uploads what the build ships as the `ios-licenses` artifact, kept 7 days, a text file and not a build ([0037](0037-ci-native-builds.md)). The iOS file needs the `Podfile.lock` that `pod install` writes on macOS: without a Mac, it is committed from that artifact, `gh run download <run> -n ios-licenses`.
- The filter's lists stay on the Android screen only: the iPhone filter does not use them ([Content filter](../product/content-filter.md#iphone)). On the iPhone, the screen shows the libraries of the app only, and the About screen offers it.

Consequences:

- The `ios-build` job runs by hand only, so a pod that changes without an npm update shows at the next `ios` or `both` run, at the latest before a release. An npm update shows on its pull request, through the lockfile test.
- `licenses/ios.json` is kept by hand from what each downloaded pod holds, like `licenses/native.json`. The podspecs of the facades declare the MIT license of React Native for Boost, glog and the others, so neither they nor the acknowledgements CocoaPods writes from them are used. The versions of the libraries in `ReactNativeDependencies` are those of their facades, which React Native derives from the podspecs it builds them with.
- The iOS notices file, which ships in the JavaScript bundle, lists about 115 libraries, and its size is about 125 KB.
- The two files repeat the texts they share, such as the MIT and Apache texts. Each app carries only its own.
- When the iPhone filter comes with lot 3, its up to 45 domains come from the AI nudify category of `lists/` ([0057](0057-ios-content-filter.md)): the licenses of their sources then join the iPhone screen.

## Update, 2026-12-17: code copied into a flust pod

flust's own pods were left out of the iOS notices, as flust's code. The reference Argon2 code copied into the `FlustBackup` pod is not flust's ([0062](0062-ios-argon2id.md)):

- A flust pod listed in `licenses/ios.json` counts like the other pods of the map, with what it holds. A component's text can be a file of the repository, such as the copy's own `LICENSE`, in place of a file of `licenses/texts/`.
- The iOS notices fail on a flust pod that is not in the map and whose folder holds a license file. `pnpm test` fails when such a file is not the text of a component that its pod holds, and when the iOS notices do not name the copied commit.

## Update, 2026-12-19: the iPhone filter lists

The iPhone app will ship the 45 names of its filter, chosen from the AI nudify category of `lists/` ([0057](0057-ios-content-filter.md#update-2026-12-19-the-45-domains)). They come from aegis today, under CC0, which asks for no notice, and would come from flust's own list otherwise. The Licenses screen credits them anyway, as Android credits every list:

- Each entry of `src/features/settings/list-licenses.ts` says whether the iPhone ships names of its source. On the iPhone, the screen shows those entries in the lists group, and the libraries as before.
- A test fails when the sources marked for the iPhone differ from the sources of the 45 names.
- The list licenses are not part of the generated notices files, on either platform, so `third-party-licenses.ios.json` and the `ios-licenses` artifact do not change.
