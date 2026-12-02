import fs from 'node:fs';
import path from 'node:path';

import { addOpenssl } from './with-android-openssl';

const root = path.join(__dirname, '..');
const read = (...file: string[]) => fs.readFileSync(path.join(root, ...file), 'utf8');

const BUILD_GRADLE = 'allprojects {\n  repositories {\n    mavenCentral()\n  }\n}\n';

describe('the OpenSSL of the Android build', () => {
  it('comes after the repositories of the template', () => {
    const gradle = addOpenssl(BUILD_GRADLE);

    expect(gradle.startsWith(BUILD_GRADLE.trimEnd())).toBe(true);
    expect(gradle).toContain("apply from: new File(rootDir, '../plugins/android-openssl.gradle')");
    expect(gradle).toContain('flustUseOpenssl(it, flustOpensslRepository, flustOpenssl)');
  });

  it('is added once when the prebuild runs again', () => {
    const once = addOpenssl(BUILD_GRADLE);

    expect(addOpenssl(once)).toBe(once);
  });

  // The substitution is written for this dependency. When expo-sqlite changes it, whether to a
  // supported OpenSSL or to another package, docs/decisions/0058-openssl-build.md is read again.
  it('replaces the only OpenSSL that expo-sqlite asks for', () => {
    const gradle = read('node_modules', 'expo-sqlite', 'android', 'build.gradle');
    const dependencies = gradle.split('\n').filter((line) => /openssl:|crypto:/i.test(line));

    expect(dependencies.map((line) => line.trim())).toEqual([
      "compileOnly 'io.github.ronickg:openssl:3.3.2-1'",
    ]);
  });

  it('is built with the NDK that React Native sets', () => {
    const versions = read('node_modules', 'react-native', 'gradle', 'libs.versions.toml');
    const ndk = /^ndkVersion = "([^"]+)"$/m.exec(versions)?.[1];

    expect(ndk).toBeDefined();
    expect(read('scripts', 'openssl.sh')).toContain(`\nOPENSSL_NDK=${ndk}\n`);
  });
});
