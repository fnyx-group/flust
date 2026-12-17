# 0044 Development modules out of production

## Context

`expo-dev-client` is a dependency of the app, so autolinking linked it into every variant, with `expo-dev-launcher`, `expo-dev-menu` and the modules only they depend on, `expo-dev-menu-interface`, `expo-manifests`, `expo-json-utils` and `expo-updates-interface`. `@expo/dom-webview`, an optional peer of `expo` that only DOM components use, was linked too. The production APK carried their classes, some of them after R8, and the Licenses screen listed them ([0043](0043-third-party-licenses.md)). flust has no DOM component, and nothing in production opens the development client.

The exclusions of `package.json` (`expo.autolinking.android.exclude`) apply to every variant, and the development build needs the development client.

## Decision

- `plugins/with-production-modules.ts`, applied to the production variant only, writes `expoAutolinking.exclude` with these modules into the generated `settings.gradle`, before `expoAutolinking.useExpoModules()`. The Gradle plugin passes them to autolinking, which adds them to the exclusions of `package.json`.
- The plugin fails the prebuild when `settings.gradle` does not call `useExpoModules()` exactly once, rather than ship the modules without notice.
- `scripts/check-android-release.sh` fails on a build whose dex holds a class of these modules' Java packages, `expo.modules.devclient`, `devlauncher`, `devmenu`, `manifests`, `jsonutils`, `updatesinterface` and `webview`. `expo-dev-menu-interface` has no Android code.
- The iPhone build gets the same exclusion from the [update of 2026-12-15](#update-2026-12-15-the-iphone-build).

## Consequences

- The production APK holds no class of these modules, and the Licenses screen no longer lists them.
- A DOM component, or any production use of these modules, needs this list changed first: the production build would fail to find the native module at run time.
- A new module that only the development client brings in is linked into production until it is added to the list. The Licenses screen shows it in review, since its file is regenerated from the production APK.

## Update, 2026-12-15: the iPhone build

Until then, the production iPhone build linked the same eight modules, 35 Expo modules in all where 27 remain without them.

- The same plugin, in the production variant only, gives the Podfile's `use_expo_modules!` the list as `exclude`, which expo-modules-autolinking reads like the Gradle one. It fails the prebuild when the Podfile does not call `use_expo_modules!` exactly once without options.
- `scripts/check-ios-pods.sh` fails on a `Podfile.lock` that holds any of their pods, by the names their podspecs give: `expo-dev-client`, `expo-dev-launcher`, `expo-dev-menu`, `expo-dev-menu-interface`, `EXManifests`, `EXJSONUtils`, `EXUpdatesInterface` and `ExpoDomWebView`. The `ios-build` job runs it after `pod install`. A Jest test keeps its list in step with the plugin's, read from the podspecs.
- `scripts/check-ios-release.sh` also fails on a built app that ships `EXDevLauncher.bundle` or `EXDevMenu.bundle`, the resources of the development client.
- The Licenses screen of the iPhone lists what the production pods hold ([0043](0043-third-party-licenses.md#update-2026-12-17-the-iphone)).
