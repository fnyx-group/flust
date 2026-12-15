import { withPodfile, withSettingsGradle, type ConfigPlugin } from 'expo/config-plugins';

// Modules the development build needs and the production app never uses: the development client
// and the modules only it depends on, and the web view of DOM components, which flust has none of.
// Linked, they ship their code and their licenses in the app even when nothing loads them. The
// exclusions of package.json apply to every variant, so these ones are added to the production
// settings.gradle and Podfile only. See docs/decisions/0044-production-modules.md.
export const DEVELOPMENT_MODULES = [
  'expo-dev-client',
  'expo-dev-launcher',
  'expo-dev-menu',
  'expo-dev-menu-interface',
  'expo-manifests',
  'expo-json-utils',
  'expo-updates-interface',
  '@expo/dom-webview',
];

const USE_EXPO_MODULES = 'expoAutolinking.useExpoModules()';

export function excludeModules(settings: string, modules: readonly string[]): string {
  const at = settings.indexOf(USE_EXPO_MODULES);
  if (at === -1 || at !== settings.lastIndexOf(USE_EXPO_MODULES)) {
    throw new Error(`settings.gradle must call ${USE_EXPO_MODULES} once.`);
  }
  const list = modules.map((name) => `'${name}'`).join(', ');
  return `${settings.slice(0, at)}expoAutolinking.exclude = [${list}]\n${settings.slice(at)}`;
}

const USE_EXPO_PODS = /^([ \t]*)use_expo_modules!$/gm;

// Gives the Podfile's call the same list, which expo-modules-autolinking reads as `exclude`.
export function excludePods(podfile: string, modules: readonly string[]): string {
  const calls = podfile.match(USE_EXPO_PODS) ?? [];
  if (calls.length !== 1) {
    throw new Error('The Podfile must call use_expo_modules! once, without options.');
  }
  const list = modules.map((name) => `'${name}'`).join(', ');
  return podfile.replace(USE_EXPO_PODS, `$1use_expo_modules!(exclude: [${list}])`);
}

export const withProductionModules: ConfigPlugin = (config) =>
  withPodfile(
    withSettingsGradle(config, (mod) => {
      if (mod.modResults.language !== 'groovy') {
        throw new Error('settings.gradle is expected in Groovy.');
      }
      mod.modResults.contents = excludeModules(mod.modResults.contents, DEVELOPMENT_MODULES);
      return mod;
    }),
    (mod) => {
      mod.modResults.contents = excludePods(mod.modResults.contents, DEVELOPMENT_MODULES);
      return mod;
    },
  );
