import fs from 'node:fs';
import path from 'node:path';

import { addTestSpecs, TESTED_PODS } from './with-ios-unit-tests';
import { DEVELOPMENT_MODULES, excludePods } from './with-production-modules';

const root = path.join(__dirname, '..');

const PODFILE = [
  "target 'flust' do",
  '  use_expo_modules!',
  '',
  '  config = use_native_modules!(config_command)',
  'end',
  '',
].join('\n');

const POD_LINES = [
  "  pod 'FlustBackup', :path => '../modules/flust-backup/ios', :testspecs => ['Tests']",
  "  pod 'FlustFilter', :path => '../modules/flust-filter/ios', :testspecs => ['Tests']",
  "  pod 'FlustPrivacy', :path => '../modules/flust-privacy/ios', :testspecs => ['Tests']",
  "  pod 'FlustVideo', :path => '../modules/flust-video/ios', :testspecs => ['Tests']",
].join('\n');

// The podspecs of flust's modules, by the folder of each from ios/.
function podspecs(): Map<string, string> {
  const found = new Map<string, string>();
  for (const module of fs.readdirSync(path.join(root, 'modules'))) {
    const ios = path.join(root, 'modules', module, 'ios');
    if (!fs.existsSync(ios)) continue;
    for (const file of fs.readdirSync(ios).filter((name) => name.endsWith('.podspec'))) {
      found.set(`../modules/${module}/ios`, fs.readFileSync(path.join(ios, file), 'utf8'));
    }
  }
  return found;
}

describe('iOS unit tests', () => {
  it('declares the pods with their test specs before Expo links the others', () => {
    expect(addTestSpecs(PODFILE)).toBe(
      PODFILE.replace('  use_expo_modules!', `${POD_LINES}\n  use_expo_modules!`),
    );
  });

  it('works with the exclusions of production, in either order', () => {
    const excluded = excludePods(PODFILE, DEVELOPMENT_MODULES);
    for (const podfile of [
      addTestSpecs(excluded),
      excludePods(addTestSpecs(PODFILE), DEVELOPMENT_MODULES),
    ]) {
      expect(podfile).toContain(`${POD_LINES}\n  use_expo_modules!(exclude: ['expo-dev-client'`);
    }
  });

  it('refuses a Podfile that already declares them', () => {
    expect(() => addTestSpecs(addTestSpecs(PODFILE))).toThrow('prebuild again with --clean');
  });

  it('fails when Expo modules are not linked once', () => {
    expect(() => addTestSpecs("target 'flust' do\nend\n")).toThrow('once');
    expect(() => addTestSpecs(PODFILE + PODFILE)).toThrow('once');
  });

  it('tests every pod of flust, with the pod and the folder of its podspec', () => {
    const specs = podspecs();
    expect([...specs.keys()].sort()).toEqual(TESTED_PODS.map(({ path: folder }) => folder).sort());
    for (const { pod, path: folder } of TESTED_PODS) {
      expect(specs.get(folder)).toMatch(new RegExp(`s\\.name\\s*=\\s*'${pod}'`));
    }
  });

  // The tests never reach the pod itself, and so never the app.
  it.each(TESTED_PODS.map(({ pod, path: folder }) => [pod, folder]))(
    '%s keeps its tests in a test spec only',
    (_pod, folder) => {
      const spec = podspecs().get(folder) ?? '';
      expect(spec).toContain("s.exclude_files = 'Tests/**/*'");
      expect(spec).toMatch(
        /s\.test_spec 'Tests' do \|test_spec\|\n\s+test_spec\.source_files = 'Tests\/\*\*\/\*\.swift'\n/,
      );
      const tests = path.join(root, 'ios', folder, 'Tests');
      expect(fs.readdirSync(tests).filter((file) => file.endsWith('Tests.swift'))).not.toEqual([]);
    },
  );
});
