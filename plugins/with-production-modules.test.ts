import { DEVELOPMENT_MODULES, excludeModules, excludePods } from './with-production-modules';

const PODFILE = [
  "target 'flust' do",
  '  use_expo_modules!',
  '',
  '  config = use_native_modules!(config_command)',
  'end',
  '',
].join('\n');

const SETTINGS = [
  'plugins {',
  '  id("expo-autolinking-settings")',
  '}',
  'expoAutolinking.useExpoModules()',
  "include ':app'",
  '',
].join('\n');

describe('production modules', () => {
  it('excludes the modules before Expo modules are linked', () => {
    const settings = excludeModules(SETTINGS, ['expo-dev-client', '@expo/dom-webview']);
    expect(settings).toContain(
      "expoAutolinking.exclude = ['expo-dev-client', '@expo/dom-webview']\nexpoAutolinking.useExpoModules()",
    );
  });

  it('leaves out the development client and the DOM web view', () => {
    expect(DEVELOPMENT_MODULES).toEqual(
      expect.arrayContaining([
        'expo-dev-client',
        'expo-dev-launcher',
        'expo-dev-menu',
        '@expo/dom-webview',
      ]),
    );
  });

  it('fails when Expo modules are not linked once', () => {
    expect(() => excludeModules("include ':app'", DEVELOPMENT_MODULES)).toThrow('once');
    expect(() => excludeModules(SETTINGS + SETTINGS, DEVELOPMENT_MODULES)).toThrow('once');
  });

  it('excludes the same modules from the pods', () => {
    const podfile = excludePods(PODFILE, ['expo-dev-client', '@expo/dom-webview']);
    expect(podfile).toContain(
      "  use_expo_modules!(exclude: ['expo-dev-client', '@expo/dom-webview'])\n",
    );
    expect(podfile).not.toMatch(/use_expo_modules!$/m);
  });

  it('fails when the pods are not linked by one call without options', () => {
    expect(() => excludePods("target 'flust' do\nend\n", DEVELOPMENT_MODULES)).toThrow('once');
    expect(() => excludePods(PODFILE + PODFILE, DEVELOPMENT_MODULES)).toThrow('once');
    expect(() =>
      excludePods(PODFILE.replace('use_expo_modules!', 'use_expo_modules!(exclude: [])'), []),
    ).toThrow('once');
  });
});
