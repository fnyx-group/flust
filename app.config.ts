import type { ConfigContext, ExpoConfig } from 'expo/config';

import { withAndroidFilter } from './plugins/with-android-filter.ts';
import { withAndroidNoBackup } from './plugins/with-android-no-backup.ts';
import { withAndroidNightWindow } from './plugins/with-android-night-window.ts';
import { withAndroidOpenssl } from './plugins/with-android-openssl.ts';
import { withAndroidUploadSigning } from './plugins/with-android-upload-signing.ts';
import { withDiscreetIdentity } from './plugins/with-discreet-identity.ts';
import { withIosUnitTests } from './plugins/with-ios-unit-tests.ts';
import { withNoUrlScheme } from './plugins/with-no-url-scheme.ts';
import { withProductionModules } from './plugins/with-production-modules.ts';
import { withScreenPrivacy } from './plugins/with-screen-privacy.ts';

const production = { name: 'flust', identifier: 'org.fnyxgroup.flust', scheme: 'flust' };

// A distinct identifier and scheme let the development build sit next to the store app on the same phone.
const variants: Record<string, typeof production> = {
  development: { name: 'flust dev', identifier: 'org.fnyxgroup.flust.dev', scheme: 'flust-dev' },
  production,
};

// The background of the dark theme for the Android window, beside the light one of app.json.
export const NIGHT_BACKGROUND = '#15141A';

// Permissions merged by the Expo template, expo-file-system and debug-only manifests, which the
// development build needs to reach Metro and the production app never uses. Blocked in production
// only. scripts/check-android-release.sh fails on a build that still has one. See
// docs/decisions/0030-production-android-permissions.md.
export const PRODUCTION_BLOCKED_PERMISSIONS = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.CHANGE_WIFI_MULTICAST_STATE',
  'android.permission.ACCESS_LOCAL_NETWORK',
];

// Everything a production build requests, the other half of the policy above. The config does not
// apply it: scripts/check-android-release.sh fails on any other permission, so a dependency that
// adds one is noticed before the release. The first two are the content filter's, which
// plugins/with-android-filter.ts declares (docs/decisions/0041-filter-network-permissions.md).
export const PRODUCTION_ANDROID_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_SYSTEM_EXEMPTED',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.USE_BIOMETRIC',
  'android.permission.VIBRATE',
  `${production.identifier}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`,
];

// EAS builds the iPhone app only: the Android one needs the OpenSSL of scripts/build-openssl.sh
// and is built on the maintainer's machine. Each profile of eas.json sets FLUST_EAS_ANDROID for
// Android, which the EAS CLI reads before it uploads anything, and EAS_BUILD_PLATFORM is set on the
// build server. See docs/decisions/0058-openssl-build.md.
function refuseAndroidOnEas(): void {
  if (process.env.FLUST_EAS_ANDROID === undefined && process.env.EAS_BUILD_PLATFORM !== 'android') {
    return;
  }
  throw new Error(
    'EAS does not build flust for Android: build it locally, as docs/development/setup.md#android-development-build and docs/development/release.md#android-bundle describe.',
  );
}

export default ({ config }: ConfigContext): ExpoConfig => {
  refuseAndroidOnEas();
  const name = process.env.APP_VARIANT || 'production';
  const variant = variants[name];
  if (!variant) {
    throw new Error(
      `Unknown APP_VARIANT "${name}". Use one of: ${Object.keys(variants).join(', ')}.`,
    );
  }
  const production = name === 'production';
  const screenPrivacy = name !== 'development';
  const configured = withScreenPrivacy(
    withAndroidNoBackup({
      ...config,
      name: variant.name,
      // Kept in production for expo-linking, which reads it at run time. withNoUrlScheme removes
      // its native registration (docs/decisions/0035-no-url-scheme-in-production.md).
      scheme: variant.scheme,
      slug: config.slug ?? 'flust',
      ios: { ...config.ios, bundleIdentifier: variant.identifier },
      android: {
        ...config.android,
        package: variant.identifier,
        blockedPermissions: [
          ...(config.android?.blockedPermissions ?? []),
          ...(production ? PRODUCTION_BLOCKED_PERMISSIONS : []),
        ],
      },
      // Hides the app from screenshots and the app switcher, except in the development build,
      // where screenshots are part of the work. See docs/decisions/0025-screen-privacy.md.
      // The measure of the filter's lists is a development tool.
      extra: { ...config.extra, screenPrivacy, filterMeasure: name === 'development' },
    }),
    screenPrivacy,
  );
  // The Android content filter ships in every variant (docs/decisions/0038-content-filter.md).
  // Its log of why the tunnel stopped is a development tool.
  // The discreet mode's second icon, in every variant (docs/decisions/0060-discreet-mode.md).
  const withFilter = withDiscreetIdentity(
    withAndroidOpenssl(withAndroidFilter(configured, { logs: name === 'development' })),
  );
  const themed = withAndroidNightWindow(withFilter, { background: NIGHT_BACKGROUND });
  // The development build keeps flust-dev, which the dev client is opened with, and the dev client.
  // Only production builds are signed for Google Play
  // (docs/decisions/0046-android-bundle-and-upload-key.md).
  const built = production
    ? withAndroidUploadSigning(withProductionModules(withNoUrlScheme(themed)))
    : themed;
  // The test specs of flust's pods, for scripts/ios-unit-tests.sh only: no build that ships has
  // them (docs/decisions/0063-ios-unit-tests.md).
  return process.env.FLUST_IOS_TESTS === '1' ? withIosUnitTests(built) : built;
};
