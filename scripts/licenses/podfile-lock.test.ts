import { parsePodfileLock } from './podfile-lock';

const LOCK = `PODS:
  - boost (1.84.0)
  - ExpoSQLite (58.0.19):
    - ExpoModulesCore
  - FlustPrivacy (0.1.0):
    - ExpoModulesCore
  - hermes-engine (250829098.0.10):
    - hermes-engine/Pre-built (= 250829098.0.10)
  - hermes-engine/Pre-built (250829098.0.10)
  - "React-Core/Default (0.88.2)":
    - React-cxxreact
  - React-Core/RCTWebSocket (0.88.2)
  - SocketRocket (0.7.1)

DEPENDENCIES:
  - boost (from \`build/facades/boost\`)
  - ExpoSQLite (from \`../node_modules/expo-sqlite/ios\`)

SPEC REPOS:
  trunk:
    - SocketRocket

EXTERNAL SOURCES:
  boost:
    :path: build/facades/boost
  ExpoSQLite:
    :path: "../node_modules/expo-sqlite/ios"
  FlustPrivacy:
    :path: "../modules/flust-privacy/ios"
  hermes-engine:
    :podspec: "../node_modules/react-native/sdks/hermes-engine/hermes-engine.podspec"
    :tag: hermes-v0.15.0
  React-Core:
    :path: "../node_modules/react-native/"

SPEC CHECKSUMS:
  boost: 0123456789abcdef

COCOAPODS: 1.16.2
`;

describe('a Podfile.lock', () => {
  it('lists each pod once, without its subspecs, with its version and source', () => {
    expect(parsePodfileLock(LOCK)).toEqual([
      { name: 'boost', version: '1.84.0', source: { path: 'build/facades/boost' } },
      {
        name: 'ExpoSQLite',
        version: '58.0.19',
        source: { path: '../node_modules/expo-sqlite/ios' },
      },
      {
        name: 'FlustPrivacy',
        version: '0.1.0',
        source: { path: '../modules/flust-privacy/ios' },
      },
      {
        name: 'hermes-engine',
        version: '250829098.0.10',
        source: {
          podspec: '../node_modules/react-native/sdks/hermes-engine/hermes-engine.podspec',
        },
      },
      { name: 'React-Core', version: '0.88.2', source: { path: '../node_modules/react-native/' } },
      { name: 'SocketRocket', version: '0.7.1', source: { repository: true } },
    ]);
  });

  it('refuses a pod at two versions', () => {
    expect(() => parsePodfileLock('PODS:\n  - A/x (1.0)\n  - A/y (2.0)\n')).toThrow(
      'A: two versions in the Podfile.lock, 1.0 and 2.0',
    );
  });

  it('refuses a file without pods', () => {
    expect(() => parsePodfileLock('COCOAPODS: 1.16.2\n')).toThrow('No pod in the Podfile.lock');
  });
});
