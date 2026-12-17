import fs from 'node:fs';
import path from 'node:path';

import android from '@/features/settings/third-party-licenses.android.json';
import ios from '@/features/settings/third-party-licenses.ios.json';
import { THIRD_PARTY_LIBRARIES as ANDROID_LIBRARIES } from '@/features/settings/third-party-licenses.android';
import { THIRD_PARTY_LIBRARIES as IOS_LIBRARIES } from '@/features/settings/third-party-licenses.ios';
import type { ThirdPartyNotices } from '@/features/settings/third-party-library';

import overrides from '../../licenses/overrides.json';
import { problemsOf } from './notices';

const PLATFORMS = [
  { platform: 'android', notices: android as ThirdPartyNotices, libraries: ANDROID_LIBRARIES },
  { platform: 'ios', notices: ios as ThirdPartyNotices, libraries: IOS_LIBRARIES },
] as const;

function lockedVersions(): Map<string, Set<string>> {
  const lockfile = fs.readFileSync(path.join(__dirname, '../../pnpm-lock.yaml'), 'utf8');
  const locked = new Map<string, Set<string>>();
  for (const [, name, version] of lockfile.matchAll(
    /^ {2}'?((?:@[^/\s]+\/)?[^@\s']+)@([^(':\s]+)/gm,
  )) {
    if (name === undefined || version === undefined) continue;
    locked.set(name, (locked.get(name) ?? new Set()).add(version));
  }
  return locked;
}

function names(libraries: readonly { name: string }[]): string[] {
  return libraries.map((library) => library.name);
}

// The committed notices of each platform, checked on every pull request. CI regenerates them from
// the release builds and fails when they differ (scripts/build-licenses.ts --check).
describe.each(PLATFORMS)(
  'the committed third-party licenses of $platform',
  ({ notices, libraries }) => {
    it('give each library an allowed license and its own text', () => {
      const problems = libraries.flatMap((library) =>
        problemsOf({ key: library.name, ...library }),
      );

      expect(problems).toEqual([]);
    });

    it('keep no text that no library uses', () => {
      const used = new Set(notices.libraries.map((library) => library.text));

      expect(Object.keys(notices.texts).filter((id) => !used.has(id))).toEqual([]);
      expect([...used].filter((id) => !(id in notices.texts))).toEqual([]);
    });

    // A dependency update that skips the update scripts fails here, on every pull request, instead
    // of only in the native build.
    it('name the versions of the lockfile', () => {
      const locked = lockedVersions();
      const stale = libraries
        .filter((library) => {
          const versions = locked.get(library.name);
          return versions !== undefined && !versions.has(library.version);
        })
        .map((library) => `${library.name}@${library.version}`);

      expect(stale).toEqual([]);
    });

    it('list each version of a library once', () => {
      const ids = libraries.map((library) => `${library.name}@${library.version}`);

      expect(new Set(ids).size).toBe(ids.length);
    });
  },
);

describe('the committed third-party licenses', () => {
  it('cover the JavaScript packages and the native code of Android', () => {
    expect(names(ANDROID_LIBRARIES)).toEqual(
      expect.arrayContaining(['react-native', 'com.facebook.react:react-android', 'SQLCipher']),
    );
  });

  it('cover the JavaScript packages and the pods of iOS', () => {
    expect(names(IOS_LIBRARIES)).toEqual(
      expect.arrayContaining(['react-native', 'expo-modules-core', 'Hermes', 'SQLCipher']),
    );
  });

  // The Gradle classpath and the APK hold none of this on iOS.
  it('keep the Android modules out of the iPhone notices', () => {
    expect(names(IOS_LIBRARIES).filter((name) => name.includes(':'))).toEqual([]);
  });

  it('name the pinned version of OpenSSL on Android', () => {
    const pins = fs.readFileSync(path.join(__dirname, '../openssl.sh'), 'utf8');
    const listed = ANDROID_LIBRARIES.find((library) => library.name === 'OpenSSL');

    expect(listed?.version).toBe(/^OPENSSL_VERSION=(.*)$/m.exec(pins)?.[1]);
  });

  // Each build reports the Maven overrides it no longer uses. An npm override may serve one
  // platform only, so it must serve at least one.
  it('use every override', () => {
    const shipped = new Set([...names(ANDROID_LIBRARIES), ...names(IOS_LIBRARIES)]);
    const unused = Object.keys(overrides).filter(
      (key) => !shipped.has(key.replace(/^(npm|maven):/, '')),
    );

    expect(unused).toEqual([]);
  });
});
