import { withProjectBuildGradle, type ConfigPlugin } from 'expo/config-plugins';

const MARKER = '// flust: OpenSSL built from source';

// expo-sqlite asks for an OpenSSL that no longer gets security fixes. In every variant, Gradle uses
// the one that scripts/build-openssl.sh builds instead, and fails when it is missing.
// See docs/decisions/0058-openssl-build.md.
export const USE_OPENSSL = `
${MARKER} (plugins/with-android-openssl.ts)
apply from: new File(rootDir, '../plugins/android-openssl.gradle')
def flustOpensslRepository = new File(rootDir, '../.openssl/repository')
def flustOpenssl = flustOpensslVersion(
    flustOpensslRepository, flustOpensslPins(new File(rootDir, '../scripts/openssl.sh')))
allprojects {
    flustUseOpenssl(it, flustOpensslRepository, flustOpenssl)
}
`;

export function addOpenssl(buildGradle: string): string {
  if (buildGradle.includes(MARKER)) return buildGradle;
  return `${buildGradle.trimEnd()}\n${USE_OPENSSL}`;
}

export const withAndroidOpenssl: ConfigPlugin = (config) =>
  withProjectBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('build.gradle is expected in Groovy.');
    }
    mod.modResults.contents = addOpenssl(mod.modResults.contents);
    return mod;
  });
