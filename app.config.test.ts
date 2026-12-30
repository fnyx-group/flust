import fs from 'node:fs';
import path from 'node:path';

import type { ExpoConfig } from 'expo/config';
import type { Mod, ModConfig } from 'expo/config-plugins';

import createConfig, {
  PRODUCTION_ANDROID_PERMISSIONS,
  PRODUCTION_BLOCKED_PERMISSIONS,
} from './app.config';
import appJson from './app.json';
import easJson from './eas.json';
import {
  FILTER_LOGS_META_DATA,
  FILTER_PERMISSIONS,
  FILTER_VPN_SERVICE,
} from './plugins/with-android-filter';
import { TESTED_PODS } from './plugins/with-ios-unit-tests';
import { themes, violet } from './src/ui/palettes';

const staticConfig = appJson.expo as ExpoConfig;
const blockedInEveryVariant = staticConfig.android?.blockedPermissions ?? [];

function configFor(variant: string | undefined) {
  const previous = process.env.APP_VARIANT;
  if (variant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variant;
  try {
    return createConfig({
      projectRoot: __dirname,
      staticConfigPath: null,
      packageJsonPath: null,
      config: staticConfig,
    });
  } finally {
    if (previous === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = previous;
  }
}

// Runs the Android manifest changes of every plugin on a bare manifest, as a prebuild would.
async function manifestFor(variant: string | undefined) {
  const config = configFor(variant);
  const manifestMod = modsOf(config)?.android?.manifest;
  if (manifestMod === undefined) throw new Error('No manifest change');
  const result = await manifestMod({
    ...config,
    modRawConfig: config,
    modResults: {
      manifest: {
        $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
        queries: [],
        application: [
          {
            $: { 'android:name': '.MainApplication' },
            activity: [{ $: { 'android:name': '.MainActivity' } }],
          },
        ],
      },
    },
    modRequest: {
      platform: 'android',
      modName: 'manifest',
      projectRoot: __dirname,
      platformProjectRoot: path.join(__dirname, 'android'),
      introspect: true,
    },
  });
  return result.modResults;
}

// The same for the styles, from the theme of the template.
async function stylesFor(variant: string | undefined) {
  const config = configFor(variant);
  const stylesMod = modsOf(config)?.android?.styles;
  if (stylesMod === undefined) throw new Error('No style change');
  const result = await stylesMod({
    ...config,
    modRawConfig: config,
    modResults: {
      resources: {
        style: [
          { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [] },
        ],
      },
    },
    modRequest: {
      platform: 'android',
      modName: 'styles',
      projectRoot: __dirname,
      platformProjectRoot: path.join(__dirname, 'android'),
      introspect: true,
    },
  });
  return result.modResults.resources.style ?? [];
}

function scriptList(name: string): string[] {
  const script = fs.readFileSync(path.join(__dirname, 'scripts/check-android-release.sh'), 'utf8');
  const list = new RegExp(`^${name}=\\(\\n([\\s\\S]*?)\\n\\)$`, 'm').exec(script)?.[1] ?? '';
  return list.split('\n').map((line) => line.trim());
}

describe('app config', () => {
  it.each([['production'], [undefined]])(
    'blocks the unused permissions in the %s variant, not those of the filter',
    (variant) => {
      const blocked = configFor(variant).android?.blockedPermissions;
      expect(blocked).toEqual([...blockedInEveryVariant, ...PRODUCTION_BLOCKED_PERMISSIONS]);
      expect(blocked?.filter((p) => FILTER_PERMISSIONS.includes(p))).toEqual([]);
    },
  );

  it('keeps them in the development variant, which reaches Metro over the network', () => {
    const blocked = configFor('development').android?.blockedPermissions;
    expect(blocked).toEqual(blockedInEveryVariant);
  });

  it('expects the permissions of the filter in production', () => {
    expect(PRODUCTION_ANDROID_PERMISSIONS).toEqual(expect.arrayContaining(FILTER_PERMISSIONS));
  });

  it('rejects an unknown variant', () => {
    expect(() => configFor('staging')).toThrow('Unknown APP_VARIANT "staging"');
  });

  it('never expects a permission it blocks', () => {
    const blocked = [...blockedInEveryVariant, ...PRODUCTION_BLOCKED_PERMISSIONS];
    expect(PRODUCTION_ANDROID_PERMISSIONS.filter((p) => blocked.includes(p))).toEqual([]);
  });
});

// Plugins register their mods on the config, which the ExpoConfig type leaves out.
function modsOf(config: ExpoConfig): ModConfig | undefined {
  return (config as ExpoConfig & { mods?: ModConfig }).mods;
}

// app.json and the prebuild cannot read the palettes. No other background color: on iOS,
// expo-system-ui would keep a copy of it outside flust's storage.
describe('what the phone draws before the first screen', () => {
  const splash = staticConfig.plugins?.find((plugin) => plugin[0] === 'expo-splash-screen')?.[1];

  it("is a violet splash over a dark window, whatever the phone's theme", () => {
    expect(staticConfig.android?.backgroundColor).toBe(themes.dark.colors.background);
    expect(splash).toMatchObject({
      backgroundColor: violet.colors.background,
      image: './assets/brand/flust-lockup-violet.png',
      android: { image: './assets/brand/flust-symbol.png' },
    });
    expect(splash).not.toHaveProperty('dark');
    expect(staticConfig.ios?.infoPlist?.UIStatusBarStyle).toBe('UIStatusBarStyleDarkContent');
  });

  it.each([['production'], [undefined], ['development']])(
    'asks for dark icons in both system bars of Android in the %s variant',
    async (variant) => {
      const splash = (await stylesFor(variant)).find(
        ({ $ }) => $.name === 'Theme.App.SplashScreen',
      );
      expect(splash?.item).toEqual([
        { $: { name: 'android:windowLightStatusBar' }, _: 'true' },
        { $: { name: 'android:windowLightNavigationBar' }, _: 'true' },
      ]);
    },
  );

  // Any other value would hide the phone's theme, which "Same as phone" follows.
  it("leaves the phone's theme readable", () => {
    expect(staticConfig.userInterfaceStyle).toBe('automatic');
    expect(staticConfig.ios).not.toHaveProperty('userInterfaceStyle');
    expect(staticConfig.android).not.toHaveProperty('userInterfaceStyle');
  });

  it('stores no background color on iOS', () => {
    expect(staticConfig.backgroundColor).toBeUndefined();
    expect(staticConfig.ios?.backgroundColor).toBeUndefined();
  });
});

describe('URL schemes', () => {
  it.each([['production'], [undefined]])(
    'are removed from the native projects in the %s variant',
    (variant) => {
      const mods = modsOf(configFor(variant));
      expect(mods?.android?.finalized).toBeDefined();
      expect(mods?.ios?.finalized).toBeDefined();
    },
  );

  it('stay in the development variant, which the dev client opens through flust-dev', () => {
    const config = configFor('development');
    expect(config.scheme).toBe('flust-dev');
    expect(modsOf(config)?.android?.finalized).toBeUndefined();
    expect(modsOf(config)?.ios?.finalized).toBeUndefined();
  });
});

describe('release signing', () => {
  it.each([['production'], [undefined]])('is set up in the %s variant', (variant) => {
    expect(modsOf(configFor(variant))?.android?.appBuildGradle).toBeDefined();
  });

  it('is left out of the development variant', () => {
    expect(modsOf(configFor('development'))?.android?.appBuildGradle).toBeUndefined();
  });
});

// EAS builds the iPhone app only (docs/decisions/0058-openssl-build.md).
describe('EAS', () => {
  const refusal = 'EAS does not build flust for Android: build it locally';

  function withEnv(env: Record<string, string>, run: () => void) {
    const previous = { ...process.env };
    Object.assign(process.env, env);
    try {
      run();
    } finally {
      process.env = previous;
    }
  }

  it.each(Object.entries(easJson.build))(
    'refuses Android with the %s profile, before anything is uploaded',
    (_profile, { env, android }) => {
      withEnv({ ...env, ...android.env }, () => {
        expect(() => configFor(env.APP_VARIANT)).toThrow(refusal);
      });
    },
  );

  it.each(['production', 'development'])(
    'refuses Android on the build server, whatever the profile, in the %s variant',
    (variant) => {
      withEnv({ EAS_BUILD_PLATFORM: 'android' }, () => {
        expect(() => configFor(variant)).toThrow(refusal);
      });
    },
  );

  it.each(Object.entries(easJson.build))('builds iOS with the %s profile', (_profile, { env }) => {
    withEnv({ ...env, EAS_BUILD_PLATFORM: 'ios' }, () => {
      expect(configFor(env.APP_VARIANT).ios?.bundleIdentifier).toContain('org.fnyxgroup.flust');
    });
  });

  // Otherwise EAS uploads the whole folder, files that only the machine's own git ignores included.
  it('uploads committed files only', () => {
    expect(easJson.cli.requireCommit).toBe(true);
  });

  // EAS picks its own Node otherwise, and pnpm refuses one older than package.json asks for.
  it.each(Object.entries(easJson.build))(
    'installs the Node version of .node-version with the %s profile',
    (_profile, { node }) => {
      const major = fs.readFileSync(path.join(__dirname, '.node-version'), 'utf8').trim();
      expect(node).toMatch(new RegExp(`^${major}\\.\\d+\\.\\d+$`));
    },
  );
});

describe('OpenSSL', () => {
  it.each([['production'], [undefined], ['development']])(
    'is the one built from source in the %s variant',
    (variant) => {
      expect(modsOf(configFor(variant))?.android?.projectBuildGradle).toBeDefined();
    },
  );
});

describe('the Android filter', () => {
  it.each([['production'], [undefined], ['development']])(
    'ships with its lists in the %s variant',
    (variant) => {
      const mods = modsOf(configFor(variant))?.android;
      expect(mods?.manifest).toBeDefined();
      expect(mods?.gradleProperties).toBeDefined();
    },
  );

  it.each([
    ['production', 'false'],
    [undefined, 'false'],
    ['development', 'true'],
  ])('logs why the tunnel stopped in the %s variant: %s', async (variant, logs) => {
    const application = (await manifestFor(variant)).manifest.application?.[0];
    const item = application?.['meta-data']?.find(
      (entry) => entry.$['android:name'] === FILTER_LOGS_META_DATA,
    );
    expect(item?.$['android:value']).toBe(logs);
  });

  it('measures its lists in the development variant only', () => {
    expect(configFor('development').extra?.filterMeasure).toBe(true);
    expect(configFor('production').extra?.filterMeasure).toBe(false);
  });
});

// withPodfile registers its mod under ios.podfile, which ModConfig does not list.
type PodfileMod = Mod<{ path: string; contents: string; language: string }>;
function podfileModOf(config: ExpoConfig): PodfileMod | undefined {
  return (modsOf(config)?.ios as { podfile?: PodfileMod } | undefined)?.podfile;
}

// The test specs of flust's pods, for the simulator tests only (docs/decisions/0063-ios-unit-tests.md).
describe('the iOS unit tests', () => {
  const PODFILE = "target 'flust' do\n  use_expo_modules!\nend\n";

  async function podfileFor(variant: string, tests: boolean) {
    const previous = process.env.FLUST_IOS_TESTS;
    if (tests) process.env.FLUST_IOS_TESTS = '1';
    else delete process.env.FLUST_IOS_TESTS;
    try {
      const config = configFor(variant);
      const podfileMod = podfileModOf(config);
      if (podfileMod === undefined) return PODFILE;
      const result = await podfileMod({
        ...config,
        modRawConfig: config,
        modResults: { path: 'ios/Podfile', contents: PODFILE, language: 'rb' },
        modRequest: {
          platform: 'ios',
          modName: 'podfile',
          projectRoot: __dirname,
          platformProjectRoot: path.join(__dirname, 'ios'),
          introspect: true,
        },
      });
      return result.modResults.contents;
    } finally {
      if (previous === undefined) delete process.env.FLUST_IOS_TESTS;
      else process.env.FLUST_IOS_TESTS = previous;
    }
  }

  it.each(['production', 'development'])(
    'are left out of the %s variant that ships',
    async (variant) => {
      expect(await podfileFor(variant, false)).not.toContain(':testspecs');
    },
  );

  it.each(['production', 'development'])(
    'are declared in the %s variant when FLUST_IOS_TESTS is 1',
    async (variant) => {
      const podfile = await podfileFor(variant, true);
      for (const { pod } of TESTED_PODS) {
        expect(podfile).toContain(`pod '${pod}', :path => `);
      }
      expect(podfile.match(/:testspecs => \['Tests'\]/g)).toHaveLength(TESTED_PODS.length);
    },
  );
});

// The database is encrypted with SQLCipher: App Store Connect asks its export questions for every
// build (docs/development/release.md#encryption-export).
describe('encryption export', () => {
  it.each(['production', 'development'])('declares the encryption in the %s variant', (variant) => {
    expect(configFor(variant).ios?.config?.usesNonExemptEncryption).toBe(true);
  });
});

// Apple's Screen Time filter, for the app and the dev app (docs/decisions/0057-ios-content-filter.md).
describe('the iPhone entitlements', () => {
  it.each(['production', 'development'])(
    'are Family Controls alone in the %s variant',
    (variant) => {
      const config = configFor(variant);
      expect(config.ios?.entitlements).toEqual({ 'com.apple.developer.family-controls': true });
      expect(modsOf(config)?.ios).not.toHaveProperty('entitlements');
    },
  );
});

describe('the release check', () => {
  it('knows the VPN service of the filter', () => {
    const script = fs.readFileSync(
      path.join(__dirname, 'scripts/check-android-release.sh'),
      'utf8',
    );
    expect(script).toContain(`filter_service=${FILTER_VPN_SERVICE}\n`);
  });

  it('blocks the same permissions as the production config', () => {
    expect(scriptList('blocked_permissions')).toEqual(PRODUCTION_BLOCKED_PERMISSIONS);
  });

  it('expects the same permissions as the production config', () => {
    expect(scriptList('expected_permissions')).toEqual(PRODUCTION_ANDROID_PERMISSIONS);
  });
});
