# Release

The checks before each store release, in order. A release that fails one is not submitted.

1. `main` is green in CI, every job of `ci.yml` and `codeql.yml` ([Testing](testing.md#ci)). A manual `both` run of the native builds on the release commit has passed ([Native builds](#native-builds)): the Android check, on the release APK and on the bundle, the iOS checks on a production build of that commit, its URL types and its third-party notices among them, and, on an iOS simulator, the Swift unit tests and the Maestro flows.
2. The version is raised in `app.json`: `expo.version` for the user, and for Android `expo.android.versionCode`, a whole number greater than the one of the last upload to Google Play, at most 2,100,000,000. The release check fails on a build whose version differs from `app.json`. For the iPhone, `expo.ios.buildNumber`, a whole number written as text, is greater than the one of the last build sent to App Store Connect for the same version: Apple refuses a number it has already received. EAS builds with the one of `app.json` (`appVersionSource` in `eas.json`), and no check compares it.
3. The Android bundle for Google Play is built and checked locally from the release commit, signed with the upload key: see [Android bundle](#android-bundle). The iPhone build comes from the `production` profile on EAS (see [Setup](setup.md#development-build)), under the rule of [iPhone entitlement](#iphone-entitlement).
4. The Android bundle passes the release check, which `scripts/build-android-bundle.sh` runs:
   - The build contains no Firebase, Google Play services or Install Referrer code, and no manifest entries for them ([0021](../decisions/0021-local-notifications.md)).
   - It requests the expected permissions only, none of those blocked in production ([0030](../decisions/0030-production-android-permissions.md)).
   - It registers no URL scheme, meaning no intent filter with a `VIEW` action and a data scheme ([0035](../decisions/0035-no-url-scheme-in-production.md)).
   - It is what Google Play accepts: the production package, not debuggable, the target API level Play requires, the version of `app.json`, the native libraries of the four ABIs, uncompressed and aligned for 16 KB pages in the 64-bit ones, and the R8 mapping and native symbols in the bundle. It is signed with the upload key, whose certificate the check knows by its SHA-256 ([0046](../decisions/0046-android-bundle-and-upload-key.md)).
   - Its `libcrypto.so` has the pinned OpenSSL version and build ID for each ABI ([OpenSSL](#openssl)).
   - It holds the patched expo-secure-store, not the prebuilt one ([Patched expo-secure-store](#patched-expo-secure-store)).
   - Its universal APK passes the same checks, and the Licenses screen lists what it ships: every dependency has its text and a license allowed by `scripts/licenses/allowed.ts` ([0043](../decisions/0043-third-party-licenses.md)).

   The check lists the permissions the build requests, the 32-bit native libraries not aligned for 16 KB pages, which it does not fail on, and prints the signer. It exits with 1 and lists what it found when the build has something it must not ship, and with 2 when it cannot read the build. A new permission is either blocked, or added to `PRODUCTION_ANDROID_PERMISSIONS` in `app.config.ts` and to the script, with a reason.

   The weekly `openssl.yml` job must also be green, or run by hand: the check compares the build with the pinned OpenSSL, not with the newest one.

5. The reference Argon2 code that the iPhone build compiles in has no known flaw: the weekly `argon2.yml` job is green, or run by hand, and the CVE list has no record for it that 0062 does not already answer. Search [cve.org](https://www.cve.org/CVERecord/SearchResults?query=phc-winner-argon2) for `phc-winner-argon2`, then for `argon2`, and read each record that names the reference code ([Argon2id on iOS](#argon2id-on-ios)).
6. Every help number was checked against its official sources within the last 400 days, which the review test enforces. Check them again every year ([0027](../decisions/0027-offline-help-resources.md)).
7. xTom has confirmed in writing that flust may use DNS.SB in its resolver chain, as a free, non-commercial app run by a non-profit association. It did on 2 January 2027, and the exchange is kept with the association's records ([0051](../decisions/0051-resolver-chain-dns-sb.md)).
8. The ANSSI declaration of flust's cryptology covers the version being released, and its receipt is kept with the association's records. On the App Store, the export questions are answered for the build ([Encryption export](#encryption-export)).
9. If the video journal is built, the privacy policy covers it ([Privacy policy](#privacy-policy)).
10. Before the first public release on Android, an independent security audit of the content filter has taken place, its TLS code included ([0033](../decisions/0033-android-filter-network-access.md)).
11. Before the first public release, a psychologist or an addiction specialist has read the four short texts of "À lire", in every language of the app, and what they asked to change is changed. The date and their profession are written in [0076](../decisions/0076-short-texts.md).
12. Before the first public release on the iPhone with the switch that keeps apps from being deleted, item 25 of the iOS part of the [manual checklist](manual-checklist.md#ios) has passed on an iPhone, above all that apps can be deleted again once it is off. Developers report a setting that stays, with no remedy but to reset the device ([0077](../decisions/0077-keep-apps-on-iphone.md)).
13. The Maestro flows and the full layout matrix (`scripts/e2e-android.sh --full-matrix`) pass on the field APK of the release bundle ([Testing](testing.md#end-to-end)), and the [manual checklist](manual-checklist.md) is done for the platforms being released: its steps [for every release](manual-checklist.md#for-every-release), and the sections of what has changed since the last one.
14. The release goes out as a phased rollout on both stores ([Scenarios](../product/scenarios.md#production-incidents)).

## Native builds

The Android build of `native.yml` runs on every pull request that touches native code, and the native builds run by hand, never on pushes or a schedule ([0037](../decisions/0037-ci-native-builds.md), [0052](../decisions/0052-android-build-on-pull-requests.md)):

- A pull request gets an `android` run when it touches `modules/`, `plugins/`, `app.json`, `app.config.ts`, `assets/`, the filter lists, the third-party notices, the dependencies, the pinned OpenSSL and its build, the release checks or `.github/actions/`.
- Every release gets a `both` run on the release commit (step 1 above).

To start one:

- In GitHub: Actions, Native builds, Run workflow, then pick the branch and the platform: `android` (the default), `ios` or `both`.
- With the GitHub CLI:

      gh workflow run native.yml --ref <branch> -f platform=android

GitHub starts it on a branch or a tag only, at its last commit: for a release commit that `main` has moved past, push a branch at that commit, run it there, then delete the branch.

The jobs are `android-release`, `ios-build`, `ios-test`, the Swift unit tests on a simulator ([Testing](testing.md#swift-on-ios), [0063](../decisions/0063-ios-unit-tests.md)), and `ios-e2e`, the Maestro flows on a simulator ([Testing](testing.md#on-ios)). The three iOS jobs run next to each other on every `ios` or `both` run. A change to the iOS app or to a screen the flows cross is worth an `ios` run before it is merged. None is a required check: check the run before merging. A job that fails with "The job was not acquired by Runner" never started: run the workflow again. No build is uploaded: the builds are checked, then dropped. `ios-build` uploads only the iOS third-party notices it generates, as the `ios-licenses` artifact ([Local iOS build](#local-ios-build)). `ios-test` and `ios-e2e` upload their logs when they fail.

## iPhone entitlement

The iPhone filter needs Apple's Family Controls (Distribution) entitlement, for `org.fnyxgroup.flust` and `org.fnyxgroup.flust.dev` ([0057](../decisions/0057-ios-content-filter.md)).

`ios.entitlements` in `app.json` has `com.apple.developer.family-controls` since 22 December 2026, for both identifiers. On each build, EAS turns on at Apple every capability it handles that the project declares, Family Controls included, and turns off those it does not declare ([iOS capabilities](https://docs.expo.dev/build-reference/ios-capabilities/)).

**Once Apple enables Family Controls on an identifier, no iOS EAS build may run, with any profile, from a commit whose `app.json` does not have the entitlement**, such as an older branch or tag: it would turn the capability off. Whether that also loses Apple's approval is not known.

Apple approved Family Controls (Distribution) on 24 December 2026, for the whole team, so for both identifiers, and it is enabled on both. The first signed build followed in the night, with the `preview` profile: EAS made an ad hoc provisioning profile with the entitlement, and the app opened on an iPhone. An App Store build, with the `production` profile, has not been tried.

The `ios` run of `native.yml` builds without signing: it proves nothing about the entitlement of a signed build. Do not take the entitlement out to get a build.

For a new identifier, such as an extension:

1. Register its App ID, explicit, and open its Capability Requests tab. If Family Controls (Distribution) does not read "Assigned" there, the Account Holder requests it.
2. Turn on Family Controls (Distribution) in its Capabilities tab, and nothing that flust does not use.
3. Build from a commit that declares the entitlement for it.

## Encryption export

flust encrypts what it keeps, with standard algorithms only, none of its own:

- The database: SQLCipher 4, with AES-256-CBC and a random 16-byte IV for each page. Each page also has an HMAC-SHA512, under a separate 256-bit key derived from the database key by PBKDF2-HMAC-SHA512 with 2 iterations. The database key is random, 256 bits, and given to SQLCipher as a raw key.
- Where the database key is kept:
  - On iOS, in the Keychain, as `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`.
  - On Android, wrapped: the Keystore holds another key, AES-256-GCM, which encrypts it. The wrapped copy is in the `SecureStore` preferences file. The Keystore does not hold the database key itself.
- The code SQLCipher runs on:
  - On iOS, Apple's CommonCrypto (`SQLCIPHER_CRYPTO_CC` in expo-sqlite's pod).
  - On Android, OpenSSL, 3.5 LTS, built from the official source ([OpenSSL](#openssl)). The declaration does not give the exact release: see [the ANSSI declaration](#france-anssi-declaration).
- The error log, on both platforms: AES-256-GCM with a 96-bit nonce and a 128-bit tag, under its own random 256-bit key, kept like the database key. The cipher is Android's, or Apple's CryptoKit ([0029](../decisions/0029-local-error-log.md)).
- On Android, the filter's settings: AES-256-GCM with a 96-bit nonce and a 128-bit tag, under a key of their own in the Android Keystore (`FilterConfigStore.kt`).
- On Android, the lookups sent to the resolvers: DNS over TLS, or DNS over HTTPS where a network blocks it, through Android's TLS, version 1.2 or 1.3 only, with Android's default cipher suites. Only the certificate authorities that ship with Android are trusted, never those added by the user. The certificate must name the resolver. No certificate is pinned (`ResolverTransport.kt`, `SystemTrust.kt`).
- From V0.3, the backup: a 256-bit key derived from a passphrase with Argon2id (version 1.3, 64 MiB, 3 passes, 4 lanes, 16-byte salt), which uses BLAKE2b, by OpenSSL's `libcrypto.so` on Android and on iOS by the reference C code of the Password Hashing Competition (`P-H-C/phc-winner-argon2`, at the commit of `scripts/argon2.sh`), copied unchanged into `modules/flust-backup/ios/argon2/` and compiled into the app; then AES-256-GCM in chunks of 64 KiB, each with a random 12-byte nonce and a 16-byte tag, by Android's `javax.crypto` or, on iOS, by CryptoKit. The salt and the nonces come from `SecureRandom` on Android and from `SecRandomCopyBytes` on iOS ([0054](../decisions/0054-encrypted-backup.md), [0062](../decisions/0062-ios-argon2id.md)).
- Random numbers come from the system, with one exception: on Android, SQLCipher's IVs and salt come from OpenSSL's random generator.
- On iOS, everything above is Apple's until V0.3: CommonCrypto, CryptoKit, the Keychain and `SecRandomCopyBytes`. From V0.3, the Argon2id code is not: it is the reference code of 0062, which flust copies and maintains. The copy is in the repository since 17 December 2026, built into the `FlustBackup` pod, and the backup of the iPhone app calls it since 18 December 2026: on iOS, the backup's key comes from that copy, and its AES-256-GCM from CryptoKit ([Argon2id on iOS](#argon2id-on-ios)).
- The iOS filter adds no cryptography of our own. [0057](../decisions/0057-ios-content-filter.md#storage-and-cryptography) lists what would change that.

Also in the app, but protecting no data:

- SHA-256 of the domain names in the Android filter's lists, cut to 8 bytes, to look names up.
- MD5 on Android, to check the font files in the cache (expo-asset).
- The `androidxBiometric` key, AES-CBC, which the AndroidX biometric library creates in the Keystore on Android 10 to test for strong biometrics. flust encrypts nothing with it.
- The algorithms in OpenSSL's `libcrypto.so` that neither SQLCipher nor the backup call.

The readable export of V0.3 is not encrypted and adds no cryptography ([0055](../decisions/0055-readable-export.md)).

These count as a cryptology means in France and as encryption under the export rules of the United States, from which both stores distribute the app.

### App Store Connect

`ios.config.usesNonExemptEncryption` is `true` in `app.json`, which sets `ITSAppUsesNonExemptEncryption` in the `Info.plist`; `scripts/check-ios-release.sh` fails on a build without it. App Store Connect then asks its export questions for each build:

- The app uses encryption, with standard algorithms, none proprietary.
- Until V0.3, on iOS, all of it is limited to what Apple's operating system provides: CommonCrypto, CryptoKit, the Keychain and `SecRandomCopyBytes`. In Apple's table, this case needs no document in App Store Connect ([Export compliance documentation](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption)).
- If the iPhone build ever ships its own implementation, such as OpenSSL for SQLCipher or a TLS library for the iOS filter, it becomes an industry standard algorithm not provided by the system. Apple then asks for the French encryption declaration, the ANSSI receipt below, to distribute the app in France. Once Apple approves a document, it gives a key value, `ITSEncryptionExportComplianceCode` in the `Info.plist`, which stops the questions on each build.
- From V0.3, the iPhone build ships Argon2id, the reference code of the Password Hashing Competition, so this case applies: the ANSSI receipt is ready before that version is submitted ([0054](../decisions/0054-encrypted-backup.md), [0062](../decisions/0062-ios-argon2id.md)). The answers name both parts of the iPhone backup: AES-256-GCM, provided by the system through CryptoKit, and Argon2id with BLAKE2b, an industry standard algorithm that the app ships.

Google Play asks no export question. The French declaration and the American rules apply to the Android app all the same.

### France: ANSSI declaration

Supplying in France a cryptology means that does more than authenticate or check integrity, and exporting it outside the European Union, needs a prior declaration to ANSSI by the supplier: the association, which publishes flust (loi n° 2004-575, article 30, and décret n° 2007-663). The décret's annex 1 lists the means exempted from any formality; the association checks whether flust falls in one before declaring.

- One form covers both: the declaration of supply in France and the export, by ticking the box for every operation on a cryptology means (annex I of the arrêté of 29 January 2015). It is filed online, on [demarche.numerique.gouv.fr](https://demarche.numerique.gouv.fr/commencer/declaration-relative-a-un-moyen-de-cryptologie).
- The form asks for the declarant, with two contacts; the product, its version and release date; what it does; and its cryptographic functions, protocols, algorithms and key lengths, as listed above. Its part C asks to classify the product in category 3 of the décret's annex 2, a general public product whose cryptography the user cannot easily change and which needs no help from the supplier to install: request it, since it lets the declared product be exported freely, without an export authorisation from ANSSI or a licence from the SBDU. Attachments: a presentation of the association, the app's description and user guide. The source code, test vectors and copies are sent only if ANSSI asks.
- The receipt ANSSI issues is kept with the association's records, and given to Apple if it asks for it. A change of the cryptography, such as a new algorithm or library, or an iOS filter that adds cryptography, means an updated declaration.

The declaration for flust 1.0 was filed on 2 December 2026, with classification in category 3 of annex 2 requested. Unless ANSSI objects, supply in France and the European Union is allowed from 2 January 2027, and export from 2 February 2027. The iOS source of Argon2id was chosen after it ([0062](../decisions/0062-ios-argon2id.md)): the association checks whether the declaration names it, and completes it if it does not.

For OpenSSL, the declaration gives no exact release. It says OpenSSL series 3, a long-term support version kept up to date with security fixes. It also asks ANSSI to confirm that updating a bundled cryptographic library, without changing an algorithm, mode or key size, needs no new declaration. ANSSI's answer will be recorded here.

### United States

Both stores export the app from the United States, under the Export Administration Regulations. flust uses standard cryptography in a product sold to the general public, so it falls under mass market encryption (5D992.c), with License Exception ENC (15 CFR 740.17(b)(1)). Its source code is public under the MPL, and publicly available source code with standard cryptography is not subject to the EAR, with no notification since 2021 ([BIS](https://www.bis.gov/learn-support/encryption-controls/encryption-items-not-subject-to-ear)). A CCATS is needed only for proprietary algorithms. Whether a yearly self-classification report is due for the binaries depends on the current text of 740.17(b)(1) and its Supplement No. 8 to part 742, which sources read differently since the rule of 29 March 2021: the association checks it before the first release.

## Upload key

Google Play signs the APKs it delivers with an app signing key that Google generates and holds (Play App Signing). Each bundle sent to Play is signed with the upload key, which only the maintainer has. Neither key, nor its passwords, ever goes into the repository: `.gitignore` covers `*.jks`, `*.keystore` and `keystore.properties`, but the keystore belongs outside the repository anyway.

Once, before the first upload:

1. Create the keystore outside the repository, with an RSA key of 4,096 bits valid for about 27 years. `keytool` asks for a password and the certificate's name fields. A PKCS12 keystore uses its store password for the key too:

       mkdir -p ~/.config/flust && chmod 700 ~/.config/flust
       keytool -genkeypair -v -storetype PKCS12 -keystore ~/.config/flust/flust-upload.jks \
         -alias flust-upload -keyalg RSA -keysize 4096 -validity 10000

2. Keep the password in a password manager. Back up the keystore to an encrypted medium kept offline, apart from the computer. If the key is lost or leaked, Google Play can register a new upload key on request. Apps already installed are not affected, since the app signing key does not change.
3. The certificate's SHA-256, which is public, is recorded in `upload_certificate_sha256` of `scripts/check-android-release.sh`: `--upload` fails on a bundle signed with any other key. If the upload key changes, write the new SHA-256 there and commit it. This command prints it:

       keytool -list -v -keystore ~/.config/flust/flust-upload.jks -alias flust-upload | grep SHA256:

4. Tell the build script where the keystore is, in the shell profile or before each release. It refuses a keystore inside the repository:

       export FLUST_UPLOAD_KEYSTORE="$HOME/.config/flust/flust-upload.jks"

   The alias is `flust-upload`, or `$FLUST_UPLOAD_KEY_ALIAS`. The passwords are never written down for the build: `scripts/build-android-bundle.sh --upload` asks for them, and gives them to its one Gradle run through that run's environment, with `--no-daemon`, so that no Gradle process keeps them once the build ends. Never put them in `gradle.properties` or a `flustUpload*` variable: the build signs with the upload key only when the script passes `-PflustRequireUploadKey=true`, and fails then if any of the four `flustUpload*` properties is missing.

In the distrobox, `~` is the container's home folder.

## Android bundle

The bundle comes from the production prebuild and the same release build type as the release APK: the same R8 settings, resources, JavaScript bundle and filter lists. It differs in how it is packaged, not in what it holds. Google Play splits it into APKs by ABI, screen density and language, signs them with the app signing key, and keeps the R8 mapping and native symbols that the bundle carries in `BUNDLE-METADATA/`.

It needs the [Android build tools](setup.md#android-build-tools), bundletool included.

1. With `FLUST_UPLOAD_KEYSTORE` set (step 4 above), from a clean working tree on the release commit:

       scripts/build-android-bundle.sh --upload --field-apk

   It asks for the keystore and key passwords (Enter for the key when it shares the keystore's), then:
   - refuses a commit that is not on `origin/main`, which it fetches, and one whose runs on GitHub are not all green, which it reads with `gh`: every job of `ci.yml` and `codeql.yml` and `android-release` must have passed, and so must any other job that ran on the commit, such as those of iOS and the weekly ones, but for the search for updates of Dependabot. A job that ran again counts by its last run;
   - refuses a working tree with changes, and any `.env*` file at the root of the repository, which Git ignores and Expo loads into the build: move it out for the release;
   - runs `pnpm install --frozen-lockfile --offline`, so that `node_modules` is what `pnpm-lock.yaml` says, and refuses a working tree the install changed;
   - builds OpenSSL if it is not there yet ([OpenSSL](#openssl));
   - runs the production prebuild, then `./gradlew --no-daemon bundleRelease` for the four ABIs, `armeabi-v7a`, `arm64-v8a`, `x86` and `x86_64`, given on the command line so that a `reactNativeArchitectures` of `~/.gradle/gradle.properties` cannot leave one out;
   - runs `scripts/check-android-release.sh --upload` on the bundle. The check also builds the bundle's universal APK, runs every APK check on it, and checks the Licenses screen against it.

   When anything fails, it deletes the upload-signed bundle in `android/` and every `.partial` folder of the release folder, so that the only upload-signed bundle is a complete archive.

2. It keeps the build in a new folder of `~/flust-releases`, or of `$FLUST_RELEASE_DIR`, outside the repository, since the next prebuild deletes `android/`. The folder is named after the version, the commit and the time, and gets that name only once every file is in it. Keep it for as long as the release can send crash reports:
   - `flust-<version>-<versionCode>-upload.aab`, the bundle to upload.
   - `-mapping.txt` and `-native-debug-symbols.zip`, which Play already reads from the bundle. They are kept in case Play asks for them again, and to read a stack trace locally.
   - `-index.android.bundle.map`, the JavaScript source map.
   - `-field.apk`, with `--field-apk`.
   - `SHA256SUMS`, the hashes of all of them.

3. Upload the `.aab` to Google Play Console.

Without `--upload`, the same script builds a bundle signed with the template's debug key, from a working tree with changes too, for local checks and field tests. It neither asks for passwords nor runs the install. Its files end in `-debug-signed`, and the folder name in `-dirty` when the tree had changes. The check fails on any other signer than the debug key, matched by its SHA-256, and Google Play refuses the bundle.

### Field tests

`--field-apk` turns the checked bundle into its universal APK, which holds every ABI, density and language, signed with the debug key of the generated project, the same as the local release APK. Install it on a phone or the emulator, and run the Maestro flows on it:

    adb install -r ~/flust-releases/<folder>/flust-<version>-<versionCode>-field.apk
    scripts/e2e-android.sh --apk ~/flust-releases/<folder>/flust-<version>-<versionCode>-field.apk

The field APK and the Google Play build have different signers: Android refuses to install one over the other. Moving a phone from one to the other needs an uninstall, which deletes all of flust's local data, with no way to recover it. Tell field testers before they install it, and use test data only.

## Local production build

To check a production build after a dependency change, build a release APK in the distrobox. It needs the Android SDK and the JDK set up as described in [Setup](setup.md#android-build-tools).

1. Build OpenSSL, once per version ([OpenSSL](#openssl)):

       scripts/build-openssl.sh

2. Generate the native project for the production variant. `--clean` deletes `android/` first, so local changes there are lost, which is expected since it is generated:

       APP_VARIANT=production pnpm expo prebuild --platform android --clean

3. Build the release APK. Gradle downloads its dependencies, and the NDK and CMake versions it needs into the SDK, the first time. The release build is signed with the template's debug key: the APK installs on a test device, but is not for the stores.

       (cd android && ./gradlew assembleRelease)

4. Run the check on it. It prints every permission the build requests, then fails on Firebase or Google Play services code, a blocked permission, an unexpected one, a URL scheme, a build without the content filter's VPN service and its two permissions, another OpenSSL than the pinned one, the prebuilt expo-secure-store, or a build Google Play refuses:

       scripts/check-android-release.sh android/app/build/outputs/apk/release/app-release.apk

   To see the permissions with their attributes, such as `maxSdkVersion`, `aapt2` lists them directly:

       "$ANDROID_HOME"/build-tools/<version>/aapt2 dump permissions android/app/build/outputs/apk/release/app-release.apk

5. After a dependency change, regenerate the notices of the Licenses screen from this APK and commit `src/features/settings/third-party-licenses.android.json`. The script fails and says why when a dependency has no license text or a license not allowed, when a native library of the APK is not in `licenses/native.json`, or when a Maven override is no longer used (an npm override that neither committed file uses fails `pnpm test`). `--check` compares instead of writing:

       scripts/update-licenses.sh

6. Optionally install it with `adb install -r`, next to the development build, which has its own identifier. It runs from its bundled JavaScript only: its `INTERNET` permission serves the content filter, and nothing loads JavaScript from Metro in a release build.

7. Go back to the development variant before working with Metro again:

       APP_VARIANT=development pnpm expo prebuild --platform android --clean

The prebuild rewrites the `android` and `ios` scripts of `package.json`. `scripts/build-android-bundle.sh` puts the file back. After a prebuild by hand, restore it with `git checkout package.json`.

## OpenSSL

On Android, SQLCipher runs on an OpenSSL that flust builds from source ([0058](../decisions/0058-openssl-build.md)). `scripts/openssl.sh` holds its version and the hashes it must have. `scripts/build-openssl.sh` builds it into `.openssl/`, and does nothing when the pinned package is already there.

To move to a new 3.5 release:

1. Read [its flaws](https://openssl-library.org/news/vulnerabilities-3.5/). One rated high or critical: the work starts the same day, and the fix ships in the next few days. A lower one: read within a week, shipped in the next release, or sooner if it touches what SQLCipher or the backup use.
2. In `scripts/openssl.sh`, change `OPENSSL_VERSION`, set `OPENSSL_REVISION` to 1, take `OPENSSL_SOURCE_SHA256` from the release page, and set `OPENSSL_SOURCE_DATE_EPOCH` to the release date.
3. Check the signature and build. It prints the new hashes: write them in `scripts/openssl.sh`.

       scripts/build-openssl.sh --record

   A signature refused means the source is not the one OpenSSL signed, or that OpenSSL changed its key: check the key at [openssl-library.org](https://openssl-library.org/source/) before changing the pin.

4. Run `scripts/build-openssl.sh`, build the release APK, and run `scripts/update-licenses.sh` for the new version in the notices.
5. Install the new APK over the previous release with data, and check that it opens and that a note saves ([Manual checklist](manual-checklist.md)). Run `scripts/argon2-check.sh` on an ARM phone: the backup's key must not change ([0054](../decisions/0054-encrypted-backup.md)).
6. CI builds it again and must find the same hash.

When React Native changes its NDK, change `OPENSSL_NDK`, raise `OPENSSL_REVISION` and start at step 3.

## Patched expo-secure-store

flust patches expo-secure-store so that a passing Keystore error never loses the key of the database ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-25-a-keystore-error-never-loses-the-key)), so that a broken Keystore key is replaced, but only once nothing is stored ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-25-a-broken-key-is-replaced-once-nothing-is-stored)), and so that a file of the keys that cannot be read is never taken for an empty one, nor a failed write for a good one ([0011](../decisions/0011-encrypted-sqlite-storage.md#update-2026-12-25-a-file-of-keys-that-cannot-be-read)). The patch is `patches/expo-secure-store@58.0.4.patch`, listed in `patchedDependencies` of `pnpm-workspace.yaml`. It changes the Android sources only. `buildFromSource`, under `expo.autolinking.android` in `package.json`, makes Gradle compile them instead of taking the library that the package ships already built.

An update of the package, such as `pnpm expo install --fix`, fails with `ERR_PNPM_UNUSED_PATCH`. Never answer it by removing the patch alone:

1. Read the changelog and the Android sources of the new version. If a read no longer deletes anything, and an error of the Keystore no longer reads as a missing key, on Android 7 to 11 too, a key that fails is replaced when nothing is stored and never otherwise, a file that cannot be read makes reads and writes fail, a confirmed erase can still remove it, and a failed write throws, the patch can go. Remove it with `eraseUnreadable` in `src/data/native/expo-key-store.ts`, `patches/jvm-test`, its step in `ci.yml`, `buildFromSource`, `scripts/secure-store-patch.test.ts` and its part of `scripts/check-android-release.sh`.
2. Otherwise, move the patch. Remove its line from `patchedDependencies`, install the new version, then make the same changes in the folder that the first command prints:

       pnpm patch expo-secure-store
       pnpm patch-commit <folder>

   Look for new paths that delete an item, create a key or return null. Remove the old patch file, and check that the comment in `pnpm-workspace.yaml` is still there. The release check looks for two texts, one of the patch and one that only the package without the patch holds: change them in `scripts/check-android-release.sh` if the new version words them otherwise.

3. Check that the stored format, the alias and the parameters of the key have not changed.
4. Run `pnpm test` and `gradle --project-dir patches/jvm-test test`, build the release APK and run the release check on it.
5. Do the steps of the manual checklist for [a key that is gone](manual-checklist.md#keystore-key-gone) and for [a file that cannot be read](manual-checklist.md#file-of-keys-that-cannot-be-read), and install the new build over the previous release with data.

## Argon2id on iOS

The iPhone backup derives its key with the reference Argon2 code, copied unchanged into `modules/flust-backup/ios/argon2/` ([0062](../decisions/0062-ios-argon2id.md)). `scripts/argon2.sh` holds the repository, the commit and the list of files copied, and `modules/flust-backup/ios/argon2.sha256` the SHA-256 of each one: `pnpm test` fails when a file differs, is missing or is not on the list. flust's function, `modules/flust-backup/ios/argon2id.c`, calls it, and the `FlustBackup` pod builds both, on one thread.

To check the copy and the function against the vectors, with the C compiler of the machine, on Linux or macOS, as the `checks` job of CI does:

    scripts/argon2-ios-check.sh

`CC` names another compiler. It exits with 1 when a vector fails, and with 2 when the copy differs from its hashes or does not build.

To check the Swift of the backup format and its call to the function against the vectors, on a Mac, as the `ios-build` job does before its build ([0054](../decisions/0054-encrypted-backup.md#update-2026-12-18-the-backup-on-ios)):

    scripts/backup-ios-check.sh

`SWIFTC` and `CC` name other compilers. It exits with 1 when a check fails, and with 2 when it cannot build.

The weekly `argon2.yml` job, through `scripts/check-argon2-upstream.sh`, fails when the default branch of `P-H-C/phc-winner-argon2` moves past the copied commit, when GitHub lists a security advisory for the repository, or when OSV lists a vulnerability for the commit. To run it locally, with gh, curl and jq:

    scripts/check-argon2-upstream.sh

When it fails, or when the CVE list names the reference code (step 5 of the release):

1. Read the change, the advisory or the record. A flaw rated high or critical: the work starts the same day, and the fix ships in the next few days. A lower one: read within a week, shipped in the next release, or sooner if it touches the derivation that the backup uses.
2. To take a new commit, copy it, which writes the files, their hashes and the commit. The script needs gh and curl, and refuses a commit that is not on the default branch of the repository, since GitHub also serves the commits of its forks at the repository's URLs:

       scripts/update-argon2.sh <commit>

   Review every line of the diff of `modules/flust-backup/ios/argon2/`, run `scripts/argon2-ios-check.sh`, then an `ios` run of the native builds: its backup format check derives the keys of the vectors through the Swift, and its notices name the new commit ([Local iOS build](#local-ios-build)). The backup's keys must not change.

3. An advisory or a vulnerability that needs no new commit, or that is already answered, is recorded in 0062 with what was decided, and its id added to `ARGON2_READ_ADVISORIES` in `scripts/argon2.sh`, so that the job fails only on new ones.

## Privacy policy

The policy is in another repository, `fnyx-group/website`, on the `confidentialite` page. It is updated by a pull request there, published with the version that needs it. Google Play's Data safety form must say the same.

With the trusted person ([0075](../decisions/0075-trusted-person.md)), the policy must say:

- What is kept: the first name and the number of one person, and a text, typed by the user. flust does not read the contacts.
- Where: on the phone only, encrypted, and in the encrypted backup the user makes. Until the user removes the person, erases everything or uninstalls flust.
- What leaves: nothing by itself. When the user taps to write or call, the messages or phone app gets the number, and the text for a message. What is sent is an ordinary message, outside flust.

Play's Data safety form: the name and the number are neither collected nor shared, since the user starts each message and each call.

If the video journal is built, the policy must say:

- What is recorded: the picture and the sound of a video, only while the person records.
- Why: for the person's own journal. flust does not analyze videos.
- The camera and microphone permissions: asked when the person first records, never used in the background, and what happens when they are refused.
- Where: on the phone only, encrypted before it is written, each video under its own key. flust sends no video, and no one else receives one.
- The date, the length and the good day mark of a video are in the encrypted database. The person sets the mark, and flust never picks a video.
- How long: until the person deletes the video, erases everything or uninstalls flust. A deleted video cannot be recovered.
- Backups: videos are in no backup of the phone, on Android or on iOS, so a lost phone loses them.
- What is not hidden: someone who can read the phone's storage sees the number, size and dates of the encrypted files.

Play's Data safety form: videos are neither collected nor shared, since they never leave the phone. The answers about the filter do not change ([Google Play VpnService declaration](../release/google-play-vpn-declaration.md#data-safety)).

## Local iOS build

On a Mac with Xcode and CocoaPods, the same build as the `ios-build` job, which runs `scripts/backup-ios-check.sh` first:

    APP_VARIANT=production pnpm expo prebuild --platform ios --clean --no-install
    (cd ios && pod install)
    (cd ios && xcodebuild build -workspace flust.xcworkspace -scheme flust -configuration Release \
      -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
      -derivedDataPath build CODE_SIGNING_ALLOWED=NO SOURCEMAP_FILE="$PWD/build/main.jsbundle.map")
    scripts/check-ios-release.sh ios/build/Build/Products/Release-iphonesimulator/flust.app ios

For the [Maestro flows](testing.md#on-ios), replace `CODE_SIGNING_ALLOWED=NO` with `CODE_SIGN_IDENTITY=-`, which signs the app to run locally and needs no Apple account. Without a signature, the simulator gives the app no keychain, and flust cannot keep the key of its database.

The release check exits with 1 when the app registers a URL scheme, holds an extension or fails another of its checks, or when the project in `ios/` does not sign it with exactly the entitlement of `app.json`, and with 2 when it cannot read the build or the project.

After a dependency change, regenerate the iOS notices of the Licenses screen from this build and commit `src/features/settings/third-party-licenses.ios.json`. The script reads `ios/Podfile.lock` and the source map that `SOURCEMAP_FILE` writes. It fails and says why when a dependency has no license text or a license not allowed, or when a pod that comes from no npm package is not in `licenses/ios.json`. `--check` compares instead of writing:

    scripts/update-ios-licenses.sh

Without a Mac, take the file from the last `ios` run of the branch. It uploads what its build ships when the build succeeds and the dependencies follow the rules, even when the committed file is out of date. It uploads nothing when the build fails, or when a dependency breaks the rules, such as a pod missing from `licenses/ios.json`, an entry of the map that the build does not hold, a license not allowed or a missing text, since `scripts/build-licenses.ts` stops before writing the file: the log of the run then lists the problems.

    gh run download <run-id> -n ios-licenses -D "$(mktemp -d)"

then copy its `third-party-licenses.ios.json` to `src/features/settings/` and review the change ([0043](../decisions/0043-third-party-licenses.md#update-2026-12-17-the-iphone)).
