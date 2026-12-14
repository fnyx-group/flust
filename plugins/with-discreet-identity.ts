import fs from 'node:fs';
import path from 'node:path';

import {
  AndroidConfig,
  IOSConfig,
  withAndroidManifest,
  withDangerousMod,
  withXcodeProject,
  type ConfigPlugin,
  type XcodeProject,
} from 'expo/config-plugins';

// The discreet mode swaps the app's icon, and on Android its name, on the home screen
// (docs/decisions/0060-discreet-mode.md). On Android the launcher shows one of two aliases of
// MainActivity, and modules/flust-privacy enables one and disables the other; the Kotlin of
// flust-privacy, flust-reminders and flust-filter names them the same way. On iOS the notebook
// icon is an alternate icon of the asset catalog, set by setAlternateIconName.
export const DEFAULT_ALIAS = 'DefaultIdentity';
export const DISCREET_ALIAS = 'DiscreetIdentity';
export const IOS_ALTERNATE_ICON = 'NotebookIcon';

const SOURCE = path.join('assets', 'discreet');
const MAIN = 'android.intent.action.MAIN';
const LAUNCHER = 'android.intent.category.LAUNCHER';

type Manifest = AndroidConfig.Manifest.AndroidManifest;
type Activity = AndroidConfig.Manifest.ManifestActivity;
type IntentFilter = NonNullable<Activity['intent-filter']>[number];
type Alias = NonNullable<
  NonNullable<Manifest['manifest']['application']>[number]['activity-alias']
>[number];

function launches(filter: IntentFilter): boolean {
  const main = filter.action?.some((action) => action.$['android:name'] === MAIN) ?? false;
  const launcher =
    filter.category?.some((category) => category.$['android:name'] === LAUNCHER) ?? false;
  return main && launcher;
}

function alias(
  packageName: string,
  name: string,
  enabled: boolean,
  label: string,
  icon: string,
  roundIcon: string,
): Alias {
  return {
    $: {
      'android:name': `${packageName}.${name}`,
      'android:targetActivity': '.MainActivity',
      'android:enabled': String(enabled),
      'android:exported': 'true',
      'android:label': label,
      'android:icon': icon,
      'android:roundIcon': roundIcon,
    },
    'intent-filter': [
      {
        action: [{ $: { 'android:name': MAIN } }],
        category: [{ $: { 'android:name': LAUNCHER } }],
      },
    ],
  } as Alias;
}

// MainActivity keeps its other intent filters and loses its launcher entry, which the two aliases
// take over. Running it again gives the same manifest.
export function setLauncherAliases(manifest: Manifest, packageName: string): Manifest {
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const main = application.activity?.find(
    (activity) => activity.$['android:name'] === '.MainActivity',
  );
  if (main === undefined) throw new Error('The manifest has no .MainActivity.');
  main['intent-filter'] = (main['intent-filter'] ?? []).filter((filter) => !launches(filter));
  const names = new Set([`${packageName}.${DEFAULT_ALIAS}`, `${packageName}.${DISCREET_ALIAS}`]);
  application['activity-alias'] = [
    ...(application['activity-alias'] ?? []).filter(
      (existing) => !names.has(existing.$?.['android:name'] ?? ''),
    ),
    alias(
      packageName,
      DEFAULT_ALIAS,
      true,
      '@string/app_name',
      '@mipmap/ic_launcher',
      '@mipmap/ic_launcher_round',
    ),
    alias(
      packageName,
      DISCREET_ALIAS,
      false,
      '@string/flust_discreet_name',
      '@mipmap/flust_discreet_icon',
      '@mipmap/flust_discreet_icon',
    ),
  ];
  return manifest;
}

// Only the app target sets an app icon: the other configurations are left as they are.
export function setAlternateIcons(project: XcodeProject): XcodeProject {
  const configurations = project.pbxXCBuildConfigurationSection() as Record<
    string,
    { buildSettings?: Record<string, string> } | string
  >;
  for (const configuration of Object.values(configurations)) {
    if (typeof configuration === 'string') continue;
    const settings = configuration.buildSettings;
    if (settings?.ASSETCATALOG_COMPILER_APPICON_NAME === undefined) continue;
    settings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = IOS_ALTERNATE_ICON;
    settings.ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = 'YES';
  }
  return project;
}

export const IOS_ICON_CONTENTS = {
  images: [
    { filename: 'notebook-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' },
  ],
  info: { version: 1, author: 'xcode' },
};

// Expo finds MainActivity by its name, so the other mods still find it once its launcher entry
// has moved to the aliases.
export const withDiscreetIdentity: ConfigPlugin = (config) => {
  const packageName = config.android?.package;
  if (packageName === undefined) throw new Error('The discreet identity needs android.package.');
  const withAliases = withAndroidManifest(config, (mod) => {
    mod.modResults = setLauncherAliases(mod.modResults, packageName);
    return mod;
  });
  const withResources = withDangerousMod(withAliases, [
    'android',
    async (mod) => {
      const root = mod.modRequest.projectRoot;
      const resources = await AndroidConfig.Paths.getResourceFolderAsync(root);
      await fs.promises.cp(path.join(root, SOURCE, 'android'), resources, { recursive: true });
      return mod;
    },
  ]);
  const withIcons = withXcodeProject(withResources, (mod) => {
    mod.modResults = setAlternateIcons(mod.modResults);
    return mod;
  });
  return withDangerousMod(withIcons, [
    'ios',
    async (mod) => {
      const root = mod.modRequest.projectRoot;
      const iconSet = path.join(
        IOSConfig.Paths.getSourceRoot(root),
        'Images.xcassets',
        `${IOS_ALTERNATE_ICON}.appiconset`,
      );
      await fs.promises.mkdir(iconSet, { recursive: true });
      await fs.promises.copyFile(
        path.join(root, SOURCE, 'ios', 'notebook-1024.png'),
        path.join(iconSet, 'notebook-1024.png'),
      );
      await fs.promises.writeFile(
        path.join(iconSet, 'Contents.json'),
        `${JSON.stringify(IOS_ICON_CONTENTS, null, 2)}\n`,
      );
      return mod;
    },
  ]);
};
