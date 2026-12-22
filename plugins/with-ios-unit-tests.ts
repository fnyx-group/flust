import { withPodfile, type ConfigPlugin } from 'expo/config-plugins';

// flust's pods that have XCTest unit tests, in the test spec named Tests of their podspec, and the
// folder of each podspec from ios/. scripts/ios-unit-tests.sh runs them on a simulator.
export const TESTED_PODS = [
  { pod: 'FlustBackup', path: '../modules/flust-backup/ios' },
  { pod: 'FlustFilter', path: '../modules/flust-filter/ios' },
  { pod: 'FlustPrivacy', path: '../modules/flust-privacy/ios' },
  { pod: 'FlustVideo', path: '../modules/flust-video/ios' },
] as const;

const USE_EXPO_PODS = /^([ \t]*)use_expo_modules!/gm;
const TEST_SPECS = ":testspecs => ['Tests']";

// Declares the pods with their test specs just before use_expo_modules!, which then leaves a pod
// already in the target as it is (expo-modules-autolinking, scripts/ios/autolinking_manager.rb).
// Its own option for tests would add the test specs of every Expo module, which need pods flust
// does not have.
export function addTestSpecs(podfile: string): string {
  const calls = podfile.match(USE_EXPO_PODS) ?? [];
  if (calls.length !== 1) {
    throw new Error('The Podfile must call use_expo_modules! once.');
  }
  // A Podfile already changed, which only a prebuild without --clean would hand over.
  if (podfile.includes(TEST_SPECS)) {
    throw new Error('The Podfile already declares the test specs: prebuild again with --clean.');
  }
  return podfile.replace(USE_EXPO_PODS, (call, indent: string) => {
    const pods = TESTED_PODS.map(
      ({ pod, path }) => `${indent}pod '${pod}', :path => '${path}', ${TEST_SPECS}\n`,
    );
    return `${pods.join('')}${call}`;
  });
}

// Only for the run of the tests: the app itself is built without the test specs, so that no build
// that ships has their targets (docs/decisions/0063-ios-unit-tests.md).
export const withIosUnitTests: ConfigPlugin = (config) =>
  withPodfile(config, (mod) => {
    mod.modResults.contents = addTestSpecs(mod.modResults.contents);
    return mod;
  });
