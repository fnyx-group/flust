import fs from 'node:fs';
import path from 'node:path';

import type { AndroidConfig } from 'expo/config-plugins';

import { supportedLanguages } from '@/lib/i18n/language';

import {
  DEFAULT_ALIAS,
  DISCREET_ALIAS,
  IOS_ICON_CONTENTS,
  setAlternateIcons,
  setLauncherAliases,
} from './with-discreet-identity';

const root = path.join(__dirname, '..');
const read = (...file: string[]) => fs.readFileSync(path.join(root, ...file), 'utf8');

const LAUNCHER = {
  action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
  category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
};

const SCHEMES = {
  action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
  data: [{ $: { 'android:scheme': 'flust-dev' } }],
};

function manifest(): AndroidConfig.Manifest.AndroidManifest {
  return {
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      queries: [],
      application: [
        {
          $: { 'android:name': '.MainApplication' },
          activity: [
            {
              $: { 'android:name': '.MainActivity', 'android:exported': 'true' },
              'intent-filter': [LAUNCHER, SCHEMES],
            },
          ],
        },
      ],
    },
  };
}

function application(result: AndroidConfig.Manifest.AndroidManifest) {
  const first = result.manifest.application?.[0];
  if (first === undefined) throw new Error('no application');
  return first;
}

describe('launcher aliases', () => {
  it('moves the launcher entry of MainActivity to two aliases, the default one enabled', () => {
    const app = application(setLauncherAliases(manifest(), 'org.fnyxgroup.flust'));

    expect(app.activity?.[0]?.['intent-filter']).toEqual([SCHEMES]);
    expect(app['activity-alias']?.map((alias) => alias.$)).toEqual([
      {
        'android:name': `org.fnyxgroup.flust.${DEFAULT_ALIAS}`,
        'android:targetActivity': '.MainActivity',
        'android:enabled': 'true',
        'android:exported': 'true',
        'android:label': '@string/app_name',
        'android:icon': '@mipmap/ic_launcher',
        'android:roundIcon': '@mipmap/ic_launcher_round',
      },
      {
        'android:name': `org.fnyxgroup.flust.${DISCREET_ALIAS}`,
        'android:targetActivity': '.MainActivity',
        'android:enabled': 'false',
        'android:exported': 'true',
        'android:label': '@string/flust_discreet_name',
        'android:icon': '@mipmap/flust_discreet_icon',
        'android:roundIcon': '@mipmap/flust_discreet_icon',
      },
    ]);
    for (const alias of app['activity-alias'] ?? []) {
      expect(alias['intent-filter']).toEqual([LAUNCHER]);
    }
  });

  it('names the aliases after the package of the variant', () => {
    const app = application(setLauncherAliases(manifest(), 'org.fnyxgroup.flust.dev'));

    expect(app['activity-alias']?.map((alias) => alias.$?.['android:name'])).toEqual([
      `org.fnyxgroup.flust.dev.${DEFAULT_ALIAS}`,
      `org.fnyxgroup.flust.dev.${DISCREET_ALIAS}`,
    ]);
  });

  it('gives the same manifest when it runs again', () => {
    const once = setLauncherAliases(manifest(), 'org.fnyxgroup.flust');
    const twice = setLauncherAliases(structuredClone(once), 'org.fnyxgroup.flust');

    expect(twice).toEqual(once);
  });

  it('refuses a manifest without MainActivity', () => {
    const empty = manifest();
    application(empty).activity = [];

    expect(() => setLauncherAliases(empty, 'org.fnyxgroup.flust')).toThrow('.MainActivity');
  });
});

describe('alternate iOS icon', () => {
  it('adds the notebook icon to the configurations of the app target only', () => {
    const configurations: Record<string, unknown> = {
      app: { buildSettings: { ASSETCATALOG_COMPILER_APPICON_NAME: 'AppIcon' } },
      app_comment: 'Debug',
      project: { buildSettings: { SDKROOT: 'iphoneos' } },
    };
    const project = { pbxXCBuildConfigurationSection: () => configurations };

    setAlternateIcons(project);

    expect(configurations).toEqual({
      app: {
        buildSettings: {
          ASSETCATALOG_COMPILER_APPICON_NAME: 'AppIcon',
          ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES: 'NotebookIcon',
          ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS: 'YES',
        },
      },
      app_comment: 'Debug',
      project: { buildSettings: { SDKROOT: 'iphoneos' } },
    });
  });

  it('has the image its icon set names, square and without transparency', () => {
    const file = path.join(
      root,
      'assets',
      'discreet',
      'ios',
      IOS_ICON_CONTENTS.images[0]!.filename,
    );
    const png = fs.readFileSync(file);

    // Width and height, then the color type of the IHDR chunk: 2 is RGB, 3 is a palette.
    expect(png.readUInt32BE(16)).toBe(1024);
    expect(png.readUInt32BE(20)).toBe(1024);
    expect([2, 3]).toContain(png[25]);
    expect(png.includes(Buffer.from('tRNS'))).toBe(false);
  });
});

describe('the native side', () => {
  it.each([
    ['modules/flust-privacy/android/src/main/java/org/fnyxgroup/flust/privacy/LauncherIdentity.kt'],
    [
      'modules/flust-reminders/android/src/main/java/org/fnyxgroup/flust/reminders/DiscreetIdentity.kt',
    ],
    ['modules/flust-filter/android/src/main/java/org/fnyxgroup/flust/filter/DiscreetIdentity.kt'],
  ])('names the discreet alias as the manifest does (%s)', (file) => {
    expect(read(file)).toContain(`"${DISCREET_ALIAS}"`);
  });

  it('names the default alias as the manifest does', () => {
    expect(
      read(
        'modules/flust-privacy/android/src/main/java/org/fnyxgroup/flust/privacy/LauncherIdentity.kt',
      ),
    ).toContain(`"${DEFAULT_ALIAS}"`);
  });

  it('has the resources the discreet alias points to', () => {
    const resources = path.join(root, 'assets', 'discreet', 'android');
    for (const file of [
      'mipmap-anydpi-v26/flust_discreet_icon.xml',
      'mipmap-anydpi/flust_discreet_icon.xml',
      'drawable/flust_discreet_foreground.xml',
      'drawable/flust_discreet_monochrome.xml',
    ]) {
      expect(fs.existsSync(path.join(resources, file))).toBe(true);
    }
  });

  // The name under the icon is the one that the screen of the discreet mode shows.
  it.each(supportedLanguages)('names the notebook in %s as the app does', (language) => {
    const { discreet } = JSON.parse(read(`src/lib/i18n/locales/${language}.json`)) as {
      discreet: { discreet: { name: string } };
    };
    const folder = language === 'en' ? 'values' : `values-${language}`;
    expect(read(`assets/discreet/android/${folder}/flust_discreet.xml`)).toContain(
      `<string name="flust_discreet_name">${discreet.discreet.name}</string>`,
    );
  });
});
